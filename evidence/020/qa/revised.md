# How a receipt reaches the customer

The checkout page sends each order to the order service. The service puts the receipt in a queue.

```mermaid
flowchart LR
  checkout[Checkout] --> orders[Orders API] --> queue[Receipt queue]
  %%@relay 1
```

## When delivery is delayed

A busy mail provider can delay a receipt even after the order has been accepted.

```mermaid
flowchart LR
  queue[Receipt queue] --> worker[Courier] --> provider[Mail provider]
  %%@relay 1
  %%@kind queue queue
  %%@kind worker worker
  %%@poster busy
  %%@step start "The mailer picks up the receipt"
  %%@send queue -> worker "Receipt"
  %%@state worker running
  %%@step busy "The provider is busy and the mailer waits"
  %%@send worker -> provider "Busy" blocked
  %%@state worker waiting "Will retry"
  %%@step retry "The provider accepts the retry and confirms delivery"
  %%@send worker -> provider "Retry"
  %%@then
  %%@send provider -> worker "Delivered"
  %%@state worker done
```

The mailer retries the receipt. The customer does not need to order again.

## Check the result

A delivery event updates the customer’s order history.

```mermaid
flowchart LR
  event[Delivery event] --> history[(Order history)]
  %%@relay 1
  %%@step saved "Order history records the delivery"
  %%@send event -> history "Delivered"
  %%@state history done "Recorded"
```

The event name in the log is

```text
receipt.delivered
```

## Related sequence

```mermaid
sequenceDiagram
  participant Mailer
  participant Provider
  Mailer->>Provider: Receipt
  Provider-->>Mailer: Accepted
```

The article ends here.
