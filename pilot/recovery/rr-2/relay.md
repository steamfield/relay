```mermaid
flowchart LR
  subgraph local[Your laptop]
    maps[Maps agent]
    mail[Mail agent]
    video[Video agent]
    photo[Photo agent]
  end
  video --> kestrel[kestrel]
  video --> heron[heron]
  mail --> wren[wren]
  maps --> wren
  maps --> heron
  photo --> heron
  photo --> kestrel

  %%@relay 1
  %%@kind maps worker
  %%@kind mail worker
  %%@kind video worker
  %%@kind photo worker
  %%@kind kestrel host
  %%@kind heron host
  %%@kind wren host
  %%@poster release

  %%@step split "Video agent takes two of the three hosts" for 3200ms
  %%@send video -> kestrel "Lock"
  %%@send video -> heron "Lock"
  %%@owner kestrel video
  %%@owner heron video
  %%@state video running "Two tasks"
  %%@state kestrel running
  %%@state heron running

  %%@step second "Mail agent takes the remaining host" for 3200ms
  %%@send mail -> wren "Lock"
  %%@owner wren mail
  %%@state mail running
  %%@state wren running

  %%@step probe "Maps agent finds no free host and waits on the laptop" for 4500ms
  %%@send maps -> wren "Locked" blocked
  %%@then
  %%@send maps -> heron "Locked" blocked
  %%@state maps waiting "Retry pending"

  %%@step release "Both tasks end and two hosts release their locks" for 1500ms
  %%@owner kestrel -
  %%@owner heron -
  %%@state video running "Collecting results"
  %%@state kestrel idle
  %%@state heron idle

  %%@step results "Two results return to Video agent" for 1700ms
  %%@send kestrel -> video "Passed"
  %%@send heron -> video "Passed"
  %%@state video done "2 passed"

  %%@step claim "Maps agent retries and gets heron" for 3200ms
  %%@send maps -> heron "Lock"
  %%@owner heron maps
  %%@state maps running
  %%@state heron running

  %%@step arrive "Photo agent finds heron taken and gets kestrel" for 3200ms
  %%@send photo -> heron "Locked" blocked
  %%@then
  %%@send photo -> kestrel "Lock"
  %%@owner kestrel photo
  %%@state photo running
  %%@state kestrel running
```
