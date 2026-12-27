-- Iowa Gold dimensions. build.py registers the inputs first: the view `silver` over the Silver
-- files the manifests list, and the tables params (first_week, last_week, coverage_end),
-- dim_week, dim_window and county_population. SQL here never contains ';' or two dashes inside a
-- string, because build.py splits statements on ';' after removing comments.

CREATE OR REPLACE TABLE dim_category AS
SELECT
    category_code,
    arg_max(category_name, ordered_on) AS category_name,
    -- The first three digits of Iowa's category code name the family (checked on 2020 and 2026).
    CASE substr(category_code, 1, 3)
        WHEN '101' THEN 'whiskey'
        WHEN '102' THEN 'tequila'
        WHEN '103' THEN 'vodka'
        WHEN '104' THEN 'gin'
        WHEN '105' THEN 'brandy'
        WHEN '106' THEN 'rum'
        WHEN '107' THEN 'ready-to-drink'
        WHEN '108' THEN 'liqueur'
        ELSE 'other'
    END AS family
FROM silver
WHERE category_code IS NOT NULL
GROUP BY category_code;

CREATE OR REPLACE VIEW lines AS
SELECT s.*, coalesce(c.family, 'other') AS family
FROM silver s
LEFT JOIN dim_category c USING (category_code);

CREATE OR REPLACE VIEW weekly_lines AS
SELECT l.*
FROM lines l, params p
WHERE l.week_start BETWEEN p.first_week AND p.last_week;

CREATE OR REPLACE TABLE dim_vendor AS
SELECT vendor_no, arg_max(vendor_name, ordered_on) AS vendor_name
FROM silver
WHERE vendor_no IS NOT NULL
GROUP BY vendor_no;

CREATE OR REPLACE TABLE dim_item AS
SELECT
    item_no,
    arg_max(item_desc, ordered_on) AS item_desc,
    arg_max(category_code, ordered_on) AS category_code,
    arg_max(family, ordered_on) AS family,
    arg_max(vendor_no, ordered_on) AS vendor_no,
    arg_max(bottle_ml, ordered_on) AS bottle_ml,
    arg_max(pack, ordered_on) AS pack
FROM lines
GROUP BY item_no;

CREATE OR REPLACE TABLE dim_county AS
SELECT
    county_fips,
    any_value(county_name) AS county_name,
    arg_max(population, year) AS population
FROM county_population
GROUP BY county_fips;

CREATE OR REPLACE TABLE dim_store AS
WITH base AS (
    SELECT
        store_no,
        arg_max(store_name, ordered_on) AS store_name,
        -- A few stores appear under two counties over the years; the latest listing is kept.
        arg_max(city, ordered_on) FILTER (WHERE city IS NOT NULL) AS city,
        arg_max(zip, ordered_on) FILTER (WHERE zip IS NOT NULL) AS zip,
        arg_max(county_fips, ordered_on) FILTER (WHERE county_fips IS NOT NULL) AS county_fips,
        arg_max(county_name, ordered_on) FILTER (WHERE county_fips IS NOT NULL) AS silver_county,
        min(week_start) AS first_week,
        max(week_start) AS last_week
    FROM weekly_lines
    GROUP BY store_no
),
recent AS (
    SELECT l.store_no, sum(l.sales_usd) AS sales_last_52w
    FROM weekly_lines l, params p
    WHERE l.week_start >= p.last_week - INTERVAL 51 WEEK
    GROUP BY l.store_no
),
banded AS (
    SELECT
        b.*,
        coalesce(r.sales_last_52w, 0) AS recent_sales,
        CASE WHEN coalesce(r.sales_last_52w, 0) > 0 THEN
            ntile(4) OVER (PARTITION BY coalesce(r.sales_last_52w, 0) > 0
                           ORDER BY r.sales_last_52w)
        END AS quartile
    FROM base b
    LEFT JOIN recent r USING (store_no)
)
SELECT
    d.store_no,
    d.store_name,
    d.city,
    d.zip,
    d.county_fips,
    coalesce(c.county_name, d.silver_county) AS county_name,
    d.first_week,
    d.last_week,
    -- Stores order every one or two weeks, so 8 quiet weeks at either end of the data mark an
    -- opening or a closing rather than a gap between orders.
    CASE
        WHEN d.first_week >= p.first_week + INTERVAL 8 WEEK
            AND d.last_week <= p.last_week - INTERVAL 8 WEEK THEN 'opened and closed'
        WHEN d.first_week >= p.first_week + INTERVAL 8 WEEK THEN 'opened'
        WHEN d.last_week <= p.last_week - INTERVAL 8 WEEK THEN 'closed'
        ELSE 'open throughout'
    END AS lifecycle,
    CAST(d.recent_sales AS DECIMAL(18, 2)) AS sales_last_52w,
    coalesce(['small', 'medium', 'large', 'extra-large'][d.quartile], 'inactive') AS size_band
FROM banded d
CROSS JOIN params p
LEFT JOIN dim_county c USING (county_fips);
