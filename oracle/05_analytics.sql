-- 1 running total
SELECT booking_id,amount,SUM(amount) OVER(ORDER BY booking_id) running_total FROM v_booking_report;
-- 2 moving window
SELECT booking_id,amount,ROUND(AVG(amount) OVER(ORDER BY booking_id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW),2) moving_avg FROM v_booking_report;
-- 3 partitioned ranking
SELECT city,title,price,RANK() OVER(PARTITION BY city ORDER BY price DESC) rnk FROM v_events;
-- 4 LAG comparison
SELECT day,revenue,revenue-LAG(revenue) OVER(ORDER BY day) change FROM
 (SELECT TRUNC(created_at) day,SUM(amount) revenue FROM v_booking_report GROUP BY TRUNC(created_at));
