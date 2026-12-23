# What it takes to open a new shop

The plan runs from January to September. A task that says what it changes leads to that part of the shop,
which is drawn below it.

```mermaid
gantt
  title A new shop
  dateFormat YYYY-MM-DD
  excludes weekends
  Summer sale                   :vert, sale, 2027-07-01, 0d
  %%@relay 1
  %%@view plan
  %%@changes retries shop.payments
  %%@changes provider shop.payments shop.bank
  %%@changes refunds shop.orders.paid shop.orders.refunded
  %%@changes carts shop.carts
  %%@changes email shop.orders shop.email

  section Getting ready
  Interview 30 shoppers         :done, interviews, 2027-01-04, 15d
  Agree the budget              :done, budget, 2027-01-25, 1d
  Map the old shop              :done, map, 2027-01-18, 15d
  Pick the card provider        :done, pick, 2027-02-01, 15d
  Plan signed off               :done, milestone, signed, 2027-02-22, 0d

  section Payments
  Retry failed charges          :done, retries, 2027-03-01, 10d
  Move to the new card provider :active, crit, provider, 2027-03-15, 35d
  Refunds in one click          :refunds, after provider, 15d
  Gift cards                    :gifts, after refunds, 20d
  Sales tax for 12 countries    :tax, 2027-05-10, 35d
  Switch the old provider off   :milestone, old, after gifts tax, 0d

  section Orders and delivery
  Save carts for later          :done, carts, 2027-03-01, 20d
  Show delivery dates           :active, dates, 2027-03-29, 30d
  Follow a parcel on a map      :parcel, after dates, 25d
  Returns collected from the door :returns, after parcel, 25d
  Split a large order           :split, 2027-06-14, 15d
  Email order updates           :email, 2027-07-05, 10d

  section Warehouse
  New label printers            :printers, 2027-05-03, 10d
  Move the stock list           :crit, stock, after printers, 40d
  Train the packers             :train, after stock, 1d
  Run old and new side by side  :both, after train, 14d

  section Launch
  Test with 20 customers        :crit, test, 2027-07-19, 20d
  Write the help pages          :help, 2027-08-02, 20d
  Fix what they find            :crit, fix, after test, 20d
  Dress rehearsal               :crit, rehearsal, 2027-09-14, 1d
  Open to everyone              :milestone, open, 2027-09-21, 0d
```

Checkout keeps the cart and sends the order on. Orders asks Payments to charge the card, writes the order down,
and has the customer emailed. Open Orders for the stages an order goes through, Payments for the messages, and
Order history for what the shop keeps.

```mermaid
flowchart LR
  checkout[Checkout] --> orders[Orders]
  checkout --> carts[(Carts)]
  orders -->|Charge| payments[Payments]
  payments --> bank[Card provider]
  orders --> history[(Order history)]
  orders -.-> email[Email]

  %%@relay 1
  %%@view shop "Shop"
  %%@kind bank external
  %%@kind email worker
  %%@step order "A customer places an order"
  %%@send checkout -> orders "Order 1042"
  %%@state orders running
  %%@step charge "Orders asks Payments to charge the card"
  %%@send orders -> payments "Charge $42"
  %%@state orders waiting "For the payment"
  %%@state payments running
  %%@step ask "Payments asks the card provider"
  %%@send payments -> bank "Charge $42"
  %%@then
  %%@send bank -> payments "Approved"
  %%@state payments done
  %%@step tell "Orders writes the order down and emails the customer"
  %%@send orders -> history "Order 1042"
  %%@send orders -> email "Order 1042"
  %%@state orders done
```

```mermaid
stateDiagram-v2
  placed: Placed
  paid: Paid
  packed: Packed
  delivered: Delivered
  refunded: Refunded
  [*] --> placed
  placed --> paid: Card approved
  paid --> packed: Picked in the warehouse
  packed --> delivered: Handed over
  paid --> refunded: Customer asks
  packed --> refunded: Customer asks
  delivered --> [*]
  refunded --> [*]

  %%@relay 1
  %%@view shop.orders
```

```mermaid
sequenceDiagram
  %%@relay 1
  %%@view shop.payments
  participant orders as Orders
  participant payments as Payments
  participant bank as Card provider
  orders->>payments: Charge $42
  payments->>bank: Charge $42
  alt Approved
    bank-->>payments: Approved
    payments-->>orders: Paid
  else Declined
    bank-->>payments: Declined
    payments-->>orders: Not paid
  end
```

```mermaid
erDiagram
  customer ||--o{ order : places
  order ||--|{ line : contains
  order ||--o| parcel : "is sent as"
  customer[Customer] {
    string name
    string email
  }
  order[Order] {
    int number PK
    date placed
    string stage
  }
  line[Item] {
    string product
    int amount
    decimal price
  }
  parcel[Parcel] {
    string address
    date delivered
  }

  %%@relay 1
  %%@view shop.history
```
