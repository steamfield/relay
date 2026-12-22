```mermaid
flowchart LR
  shop[Flower shop] --> desk[Courier desk]
  desk --> north[North van]
  desk --> south[South van]
  south --> customer[Customer]

  %%@relay 1
  %%@kind shop client
  %%@kind customer client
  %%@poster deliver

  %%@step order "Flower shop asks for a pickup" for 3200ms
  %%@send shop -> desk "Pickup"
  %%@state desk running "Finding a van"
  %%@state shop waiting "Bouquet ready"

  %%@step book "Courier desk tries two vans" for 3200ms
  %%@send desk -> north "Full" blocked
  %%@then
  %%@send desk -> south "Book"
  %%@owner south desk
  %%@state south running "On the way"
  %%@state desk running "Van booked"

  %%@step deliver "The bouquet reaches the customer" for 3200ms
  %%@send south -> customer "Bouquet"
  %%@owner south -
  %%@state customer done "Bouquet received"
  %%@state south idle

  %%@step confirm "The news travels back to the shop" for 3200ms
  %%@send south -> desk "Delivered"
  %%@state desk done "Order closed"
  %%@then
  %%@send desk -> shop "Receipt"
  %%@state shop done "Order complete"
```
