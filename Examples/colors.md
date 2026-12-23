# Which parts of checkout are down?

A color means what the legend says it means. The parts that share a color share a class.

```mermaid
flowchart LR
  shop[Shop] --> payments[Payments]:::down --> bank[Card provider]
  shop --> stock[Stock]:::slow
  shop --> mail[Receipts]
  classDef down fill:#f4a6a0
  classDef slow fill:#f6d58a

  %%@relay 1
  %%@legend down "Down right now"
  %%@legend slow "Slower than usual"
```
