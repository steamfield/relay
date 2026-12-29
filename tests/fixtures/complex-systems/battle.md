```mermaid
flowchart TB
  user[Clients] --> dns[Global traffic manager]
  subgraph east[East region]
    a[Ingress East] --> ax[Order service East] & ay[Catalog East]
    ax --> ac[(Redis East)] & adb[(East writer)] & aq[Outbox East]
    ay --> ac & adb
    aq --> aw[Workers East]
  end
  subgraph west[West region]
    b[Ingress West] --> bx[Order service West] & by[Catalog West]
    bx --> bc[(Redis West)] & bdb[(West standby)] & bq[Outbox West]
    by --> bc & bdb
    bq --> bw[Workers West]
  end
  dns ==> a
  dns -.->|On failure| b
  adb -->|Replicate| bdb
  bdb -.->|Reconcile| adb
  aq -->|Mirror| bq
  aw & bw --> payment[Payment processor] & audit[(Audit store)]
  payment -->|Notify| dns
  ax & bx --> auth[Identity]
  ax & bx & aw & bw --> telemetry[Monitoring]
  telemetry -->|Drain| dns
  %%@relay 1
  %%@view failover "Regional failover"
```
