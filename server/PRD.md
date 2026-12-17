# Vigil Product Decisions

## Incident handling

- Pausing a service does not automatically close an active incident. Monitoring stops with the service; an admin must resolve the incident manually.
- Manual resolution is allowed while the service is still down. A later failing check may open a new incident; this is expected.
- If a project member who is assigned to an incident is removed, keep the assignment for history. Incident details continue to show the assignee email and expose whether the assignee is still a project member so clients can label former members clearly.

## Alert delivery

- Render's free tier may block outbound SMTP. If SMTP delivery is unavailable, replace the email channel transport with an HTTP email API such as Resend or Brevo; keep the channel interface unchanged.
- Development email is sent only through Mailtrap sandbox credentials or Ethereal, never to a real inbox.
- Alert rules include `opened`, `reopened`, and `resolved` by default. Reopen events are operationally important and should notify recipients by default.
- A manual resolve emits `resolved` even if the service remains down. A later failure threshold can emit `opened`; this may produce resolved and opened alerts in quick succession.
