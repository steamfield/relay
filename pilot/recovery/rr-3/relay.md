```mermaid
flowchart LR
  subgraph local[Your laptop]
    rust[Rust agent]
    swift[Swift agent]
    kotlin[Kotlin agent]
    ruby[Ruby agent]
  end
  ruby --> delta[delta]
  ruby --> mesa[mesa]
  kotlin --> fjord[fjord]
  swift --> fjord
  rust --> fjord
  rust --> delta

  %%@relay 1
  %%@kind rust worker
  %%@kind swift worker
  %%@kind kotlin worker
  %%@kind ruby worker
  %%@kind delta host
  %%@kind fjord host
  %%@kind mesa host
  %%@poster take

  %%@step split "Ruby agent takes two of the three hosts" for 3200ms
  %%@send ruby -> delta "Lock"
  %%@send ruby -> mesa "Lock"
  %%@owner delta ruby
  %%@owner mesa ruby
  %%@state ruby running "Two tasks"
  %%@state delta running
  %%@state mesa running

  %%@step second "Kotlin agent takes the remaining host" for 3200ms
  %%@send kotlin -> fjord "Lock"
  %%@owner fjord kotlin
  %%@state kotlin running
  %%@state fjord running

  %%@step probe "Swift agent finds fjord taken and waits on the laptop" for 3200ms
  %%@send swift -> fjord "Locked" blocked
  %%@state swift waiting "Retry pending"

  %%@step return "One run ends without a pass" for 2500ms
  %%@send fjord -> kotlin "Timed out"
  %%@owner fjord -
  %%@state kotlin failed "No result"
  %%@state fjord idle

  %%@step take "Swift agent retries and gets fjord" for 2700ms
  %%@send swift -> fjord "Lock"
  %%@owner fjord swift
  %%@state swift running
  %%@state fjord running

  %%@step results "Two results return to Ruby agent" for 2500ms
  %%@send delta -> ruby "Passed"
  %%@send mesa -> ruby "Passed"
  %%@owner delta -
  %%@owner mesa -
  %%@state ruby done "2 passed"
  %%@state delta idle
  %%@state mesa idle

  %%@step last "Rust agent finds fjord taken and gets delta" for 3200ms
  %%@send rust -> fjord "Locked" blocked
  %%@then
  %%@send rust -> delta "Lock"
  %%@owner delta rust
  %%@state rust running
  %%@state delta running
```
