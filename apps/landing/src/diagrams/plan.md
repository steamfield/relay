# Winter plan

```mermaid
gantt
  title Winter plan
  dateFormat YYYY-MM-DD
  excludes weekends
  %%@relay 1
  %%@view plan
  %%@changes retries shop.orders.payclient
  %%@changes provider shop.orders shop.stripe
  %%@changes checkout shop.web.checkout
  %%@changes parcels shop.mobile shop.background

  section Payments
  Retry failed charges :done, retries, 2026-12-07, 5d
  Move to a new card provider :active, crit, provider, 2026-12-14, 15d
  Switch the old one off :milestone, off, after provider, 0d
  section Shopping
  Pay without an account :checkout, 2027-01-11, 5d
  Follow a parcel :parcels, 2027-01-18, 10d
```
