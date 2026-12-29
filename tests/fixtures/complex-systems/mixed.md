```mermaid
flowchart LR
  a --> b
```
```mermaid
architecture-beta
  service db(database)[Database]
  service api(server)[API]
  api:R -- L:db
```
```mermaid
C4Context
  Person(customer, "Customer")
  System(app, "App")
  Rel(customer, app, "Uses")
```
