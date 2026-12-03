-- Progress per (task, student). security_invoker makes the view run with the rights of
-- the caller, so the RLS of the underlying tables applies. Without it a view runs as its
-- owner and the publishable/anon key could read progress through it.
CREATE VIEW student_task_progress WITH (security_invoker = true) AS
SELECT s.task_id,
       s.student_id,
       count(*)                                          AS attempts,
       bool_or(s.status = 'match')                       AS solved,
       (SELECT count(*) FROM hints h
         WHERE h.task_id = s.task_id AND h.student_id = s.student_id
           AND NOT h.blocked)                            AS hints_used,
       (SELECT count(*) FROM feedback f
         WHERE f.task_id = s.task_id AND f.student_id = s.student_id) AS explanations_used,
       max(s.created_at)                                 AS last_activity
FROM submissions s
GROUP BY s.task_id, s.student_id;
