## Refund a customer

A refund starts in the support app. The bank decides when the money arrives.

- A refund under $50 needs no approval.
- The customer gets an email once it's sent.

```mermaid
flowchart LR
  support[Support app] --> refunds[Refunds API]
  refunds --> bank[Bank]

  %%@relay 1
  %%@step ask "Support asks for a refund"
  %%@send support -> refunds "$40"
  %%@state refunds running
  %%@step send "The bank sends the money back"
  %%@send refunds -> bank "Refund"
  %%@state refunds done
  %%@state bank done "Sent"
```
