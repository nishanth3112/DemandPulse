-- Weekly and monthly marts. Sales are what licensed stores paid the state.

CREATE OR REPLACE TABLE store_week AS
WITH ordered AS (
    SELECT
        store_no,
        week_start,
        sum(sales_usd) AS sales_usd,
        sum(liters) AS liters,
        sum(bottles) AS bottles,
        count(DISTINCT invoice_id) AS invoices
    FROM weekly_lines
    GROUP BY ALL
)
-- Every week of a store's trading life, with zeros when it placed no order that week.
SELECT
    d.store_no,
    w.week_start,
    CAST(coalesce(o.sales_usd, 0) AS DECIMAL(18, 2)) AS sales_usd,
    coalesce(o.liters, 0) AS liters,
    CAST(coalesce(o.bottles, 0) AS BIGINT) AS bottles,
    CAST(coalesce(o.invoices, 0) AS BIGINT) AS invoices
FROM dim_store d
JOIN dim_week w ON w.week_start BETWEEN d.first_week AND d.last_week
LEFT JOIN ordered o ON o.store_no = d.store_no AND o.week_start = w.week_start;

CREATE OR REPLACE TABLE store_category_week AS
SELECT
    store_no,
    week_start,
    family,
    CAST(sum(sales_usd) AS DECIMAL(18, 2)) AS sales_usd,
    sum(liters) AS liters,
    CAST(sum(bottles) AS BIGINT) AS bottles
FROM weekly_lines
GROUP BY ALL;

CREATE OR REPLACE TABLE county_week AS
WITH weekly AS (
    -- Counties come from dim_store, so lines missing a county still count for the store's county.
    SELECT
        d.county_fips,
        l.week_start,
        sum(l.sales_usd) AS sales_usd,
        sum(l.liters) AS liters,
        sum(l.bottles) AS bottles,
        count(DISTINCT l.store_no) AS stores
    FROM weekly_lines l
    JOIN dim_store d USING (store_no)
    WHERE d.county_fips IS NOT NULL
    GROUP BY ALL
)
SELECT
    w.county_fips,
    w.week_start,
    CAST(w.sales_usd AS DECIMAL(18, 2)) AS sales_usd,
    w.liters,
    CAST(w.bottles AS BIGINT) AS bottles,
    CAST(w.stores AS BIGINT) AS stores,
    -- Weeks after the newest Census estimate use the newest estimate.
    CAST(w.sales_usd AS DOUBLE) / p.population AS sales_per_person
FROM weekly w
LEFT JOIN county_population p
    ON p.county_fips = w.county_fips
    AND p.year = least(year(w.week_start), (SELECT max(year) FROM county_population));

CREATE OR REPLACE TABLE vendor_week AS
SELECT
    vendor_no,
    week_start,
    CAST(sum(sales_usd) AS DECIMAL(18, 2)) AS sales_usd,
    sum(liters) AS liters,
    CAST(sum(bottles) AS BIGINT) AS bottles
FROM weekly_lines
GROUP BY ALL;

CREATE OR REPLACE TABLE item_month AS
SELECT
    l.item_no,
    CAST(date_trunc('month', l.ordered_on) AS DATE) AS month_start,
    CAST(sum(l.sales_usd) AS DECIMAL(18, 2)) AS sales_usd,
    sum(l.liters) AS liters,
    CAST(sum(l.bottles) AS BIGINT) AS bottles
FROM lines l, params p
WHERE last_day(l.ordered_on) <= p.coverage_end
GROUP BY ALL;

CREATE OR REPLACE TABLE price_tier_week AS
SELECT
    week_start,
    family,
    -- Tiers by the state's price per 750 ml equivalent (spec section 5).
    CASE
        WHEN state_price * 750.0 / bottle_ml < 15 THEN 'value'
        WHEN state_price * 750.0 / bottle_ml < 30 THEN 'standard'
        WHEN state_price * 750.0 / bottle_ml < 50 THEN 'premium'
        WHEN state_price * 750.0 / bottle_ml >= 50 THEN 'super-premium'
    END AS tier,
    CAST(sum(sales_usd) AS DECIMAL(18, 2)) AS sales_usd,
    sum(liters) AS liters,
    CAST(sum(bottles) AS BIGINT) AS bottles
FROM weekly_lines
GROUP BY ALL;
