# A shop

```mermaid
flowchart LR
  shopper[Shopper] --> store[Online shop]
  store --> support[Support]
  store --> depot[(Depot)]

%%@relay 1
%%@view shop "Shop"
```

What people ask Support about:

```mermaid
pie showData
  title Why customers call
  "Late parcel" : 42
  "Wrong size" : 27
  "Card declined" : 19
  "Something else" : 12

%%@relay 1
%%@view shop.support
%%@summary "Why people called this month."
```
