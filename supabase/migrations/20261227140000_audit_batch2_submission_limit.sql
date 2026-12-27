-- Audit batch 2, package F: #38. Visitors cannot read submissions, so the limit counted zero
-- rows for them and never applied. The function now counts with its owner's rights.
ALTER FUNCTION public.enforce_inquiry_submission_rate_limit() SECURITY DEFINER;
REVOKE ALL ON FUNCTION public.enforce_inquiry_submission_rate_limit() FROM PUBLIC, anon, authenticated;
