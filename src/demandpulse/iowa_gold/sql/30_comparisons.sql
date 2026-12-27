-- Comparison windows (dim_window): the current period against the previous one, from daily Silver
-- dates, so calendar years match Silver's yearly totals exactly.

CREATE OR REPLACE TABLE store_scorecard AS
WITH per_store AS (
    SELECT
        w.comparison,
        l.store_no,
        sum(l.sales_usd) FILTER (WHERE l.ordered_on BETWEEN w.current_start AND w.current_end)
            AS current_sales,
        sum(l.sales_usd) FILTER (WHERE l.ordered_on BETWEEN w.previous_start AND w.previous_end)
            AS previous_sales,
        sum(l.liters) FILTER (WHERE l.ordered_on BETWEEN w.current_start AND w.current_end)
            AS current_liters,
        sum(l.liters) FILTER (WHERE l.ordered_on BETWEEN w.previous_start AND w.previous_end)
            AS previous_liters,
        count(DISTINCT l.invoice_id)
            FILTER (WHERE l.ordered_on BETWEEN w.current_start AND w.current_end)
            AS current_invoices
    FROM lines l
    JOIN dim_window w ON l.ordered_on BETWEEN w.previous_start AND w.current_end
    GROUP BY w.comparison, l.store_no
    -- The join range spans the gap between periods; a store trading only there has no row.
    HAVING current_sales IS NOT NULL OR previous_sales IS NOT NULL
        OR current_liters IS NOT NULL OR previous_liters IS NOT NULL
)
SELECT
    s.comparison,
    s.store_no,
    d.county_fips,
    d.size_band,
    CAST(coalesce(s.current_sales, 0) AS DECIMAL(18, 2)) AS current_sales,
    CAST(coalesce(s.previous_sales, 0) AS DECIMAL(18, 2)) AS previous_sales,
    CAST(coalesce(s.current_sales, 0) - coalesce(s.previous_sales, 0) AS DECIMAL(18, 2)) AS change,
    CASE WHEN coalesce(s.previous_sales, 0) > 0 THEN
        CAST(coalesce(s.current_sales, 0) - s.previous_sales AS DOUBLE)
        / CAST(s.previous_sales AS DOUBLE)
    END AS change_pct,
    coalesce(s.current_liters, 0) AS current_liters,
    coalesce(s.previous_liters, 0) AS previous_liters,
    CAST(coalesce(s.current_invoices, 0) AS BIGINT) AS current_invoices,
    -- Like-for-like: the store traded through both periods, so its change is not an opening or
    -- a closing. Gold's full weeks bound both ends.
    -- A store absent from dim_store traded only in partial weeks, so it is not like-for-like.
    coalesce(d.first_week <= greatest(CAST(date_trunc('week', w.previous_start) AS DATE), p.first_week)
        AND d.last_week >= least(CAST(date_trunc('week', w.current_end) AS DATE), p.last_week), false)
        AS like_for_like
FROM per_store s
JOIN dim_window w USING (comparison)
LEFT JOIN dim_store d USING (store_no)
CROSS JOIN params p;

CREATE OR REPLACE TABLE revenue_bridge AS
WITH by_family AS (
    SELECT
        w.comparison,
        l.family,
        coalesce(sum(l.liters)
            FILTER (WHERE l.ordered_on BETWEEN w.current_start AND w.current_end), 0) AS l1,
        coalesce(sum(l.sales_usd)
            FILTER (WHERE l.ordered_on BETWEEN w.current_start AND w.current_end), 0) AS s1,
        coalesce(sum(l.liters)
            FILTER (WHERE l.ordered_on BETWEEN w.previous_start AND w.previous_end), 0) AS l0,
        coalesce(sum(l.sales_usd)
            FILTER (WHERE l.ordered_on BETWEEN w.previous_start AND w.previous_end), 0) AS s0
    FROM lines l
    JOIN dim_window w ON l.ordered_on BETWEEN w.previous_start AND w.current_end
    GROUP BY w.comparison, l.family
),
totals AS (
    SELECT comparison, sum(l1) AS l1, sum(s1) AS s1, sum(l0) AS l0, sum(s0) AS s0
    FROM by_family
    GROUP BY comparison
),
rates AS (
    -- Each family's share of liters (sh) and price per liter (p) in each period. A family absent
    -- from one period borrows its price from the other; its share there is 0, so the borrowed
    -- price moves sales between mix and price but cannot change the total.
    SELECT
        f.comparison,
        f.l1 / nullif(t.l1, 0) AS sh1,
        f.l0 / nullif(t.l0, 0) AS sh0,
        coalesce(CAST(f.s1 AS DOUBLE) / nullif(f.l1, 0), CAST(f.s0 AS DOUBLE) / nullif(f.l0, 0), 0)
            AS p1,
        coalesce(CAST(f.s0 AS DOUBLE) / nullif(f.l0, 0), CAST(f.s1 AS DOUBLE) / nullif(f.l1, 0), 0)
            AS p0
    FROM by_family f
    JOIN totals t USING (comparison)
),
effects AS (
    SELECT
        comparison,
        sum(coalesce(sh1, 0) * (p1 - p0)) AS price_rate,
        sum((coalesce(sh1, 0) - coalesce(sh0, 0)) * p0) AS mix_rate
    FROM rates
    GROUP BY comparison
)
SELECT
    w.comparison,
    w.kind,
    w.current_start,
    w.current_end,
    w.previous_start,
    w.previous_end,
    CAST(t.s1 AS DECIMAL(18, 2)) AS current_sales,
    CAST(t.s0 AS DECIMAL(18, 2)) AS previous_sales,
    t.l1 AS current_liters,
    t.l0 AS previous_liters,
    CAST(t.s1 - t.s0 AS DOUBLE) AS total_change,
    -- Volume: the change in liters at the previous average price. Mix: the shift between
    -- families at previous family prices. Price: each family's change in price per liter at the
    -- current shares. With no previous liters, the whole change is volume.
    CASE WHEN t.l0 = 0 THEN CAST(t.s1 - t.s0 AS DOUBLE)
        ELSE (t.l1 - t.l0) * CAST(t.s0 AS DOUBLE) / t.l0
    END AS volume_effect,
    CASE WHEN t.l0 = 0 THEN 0 ELSE t.l1 * e.price_rate END AS price_effect,
    CASE WHEN t.l0 = 0 THEN 0 ELSE t.l1 * e.mix_rate END AS mix_effect
FROM totals t
JOIN effects e USING (comparison)
JOIN dim_window w USING (comparison);
