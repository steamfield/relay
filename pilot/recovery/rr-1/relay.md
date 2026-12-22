```mermaid
flowchart LR
  subgraph local[Your laptop]
    docs[Docs agent]
    cart[Cart agent]
    login[Login agent]
    search[Search agent]
  end
  docs --> oak[oak]
  docs --> cedar[cedar]
  cart --> oak
  cart --> birch[birch]
  cart --> cedar
  login --> cedar
  search --> birch

  %%@relay 1
  %%@kind docs worker
  %%@kind cart worker
  %%@kind login worker
  %%@kind search worker
  %%@kind oak host
  %%@kind birch host
  %%@kind cedar host
  %%@poster arrive

  %%@step split "Cart agent takes all three hosts" for 3200ms
  %%@send cart -> oak "Lock"
  %%@send cart -> birch "Lock"
  %%@send cart -> cedar "Lock"
  %%@owner oak cart
  %%@owner birch cart
  %%@owner cedar cart
  %%@state cart running "Three tasks"
  %%@state oak running
  %%@state birch running
  %%@state cedar running

  %%@step busy "Docs and Login agents wait on the laptop while the locks are held" for 4500ms
  %%@state birch done
  %%@state docs waiting "Retry pending"
  %%@state login waiting "Retry pending"

  %%@step release "The last task ends and all three hosts release their locks" for 1500ms
  %%@owner oak -
  %%@owner birch -
  %%@owner cedar -
  %%@state cart running "Collecting results"
  %%@state oak idle
  %%@state birch idle
  %%@state cedar idle

  %%@step results "Three results return to Cart agent" for 1700ms
  %%@send oak -> cart "Passed"
  %%@send birch -> cart "Passed"
  %%@send cedar -> cart "Failed"
  %%@state cart failed "1 of 3 failed"

  %%@step claim "Login agent retries first and gets cedar" for 3200ms
  %%@send login -> cedar "Lock"
  %%@owner cedar login
  %%@state login running
  %%@state cedar running

  %%@step next "One waiting agent is turned away once and then gets a host" for 3200ms
  %%@send docs -> cedar "Locked" blocked
  %%@then
  %%@send docs -> oak "Lock"
  %%@owner oak docs
  %%@state docs running
  %%@state oak running

  %%@step arrive "Search agent takes the last free host without waiting" for 3200ms
  %%@send search -> birch "Lock"
  %%@owner birch search
  %%@state search running
  %%@state birch running
```
