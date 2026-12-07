-- Big screen: a host may run a game from a shared screen without taking a seat.
-- Apply in the Supabase SQL editor BEFORE deploying the code that creates such
-- sessions; without it the seatless host's screen gets no live updates in a
-- private game (its subscription is refused).
--
-- Same function as 0014, plus one case: the session's host may listen even
-- when they aren't on the roster. Nothing else changes; the policy that calls
-- it is untouched.

CREATE OR REPLACE FUNCTION public.can_listen_to_session(code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.sessions s
    WHERE s.share_code = code
      AND (
        s.is_public
        OR s.host_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.session_players sp
          WHERE sp.session_id = s.id
            AND sp.player_id = auth.uid()
            AND sp.is_active
        )
      )
  );
$$;

-- CREATE OR REPLACE keeps the grants from 0014; restated so this file stands alone.
REVOKE ALL ON FUNCTION public.can_listen_to_session(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_listen_to_session(text) TO anon, authenticated;
