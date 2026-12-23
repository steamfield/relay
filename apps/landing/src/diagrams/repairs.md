# Repairs

```mermaid
flowchart LR
  customer[Customer] -->|Calls| front-desk[Front desk]
  customer -->|Emails| front-desk
  front-desk --> wait{Can it<br/>wait?}
  wait -->|No| on-call[Engineer<br/>on call]
  wait -->|Yes| visits[(Booked<br/>visits)]
  front-desk --- visits
```
