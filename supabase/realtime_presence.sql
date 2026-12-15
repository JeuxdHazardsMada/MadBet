-- KLSBET ONLINE PRESENCE

DROP POLICY IF EXISTS
"Authenticated users can see KLSBET online presence"
ON realtime.messages;

DROP POLICY IF EXISTS
"Authenticated users can send KLSBET online presence"
ON realtime.messages;


-- ALLOW AUTHENTICATED USERS TO SEE ONLINE PRESENCE

CREATE POLICY
"Authenticated users can see KLSBET online presence"
ON realtime.messages
FOR SELECT
TO authenticated
USING (
  extension = 'presence'
  AND (SELECT auth.uid()) IS NOT NULL
);


-- ALLOW AUTHENTICATED USERS TO SEND ONLINE PRESENCE

CREATE POLICY
"Authenticated users can send KLSBET online presence"
ON realtime.messages
FOR INSERT
TO authenticated
WITH CHECK (
  extension = 'presence'
  AND (SELECT auth.uid()) IS NOT NULL
);
