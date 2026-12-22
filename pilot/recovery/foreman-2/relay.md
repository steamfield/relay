```mermaid
flowchart LR
  lead[Search lead] --> board[Foreman daemon]
  board --> index[index-build]
  board --> filters[filter-panel]
  board --> ranking[ranking-rules]

  %%@relay 1
  %%@kind lead client
  %%@kind index worker
  %%@kind filters worker
  %%@kind ranking worker
  %%@rows board index filters ranking
  %%@poster merge

  %%@step start "Search lead starts three tasks through Foreman" for 3200ms
  %%@send lead -> board "Start"
  %%@state board running "Three tasks"
  %%@state lead running "Supervising"

  %%@step assign "Foreman dispatches three independent tasks" for 3200ms
  %%@send board -> index "Task"
  %%@send board -> filters "Task"
  %%@send board -> ranking "Task"
  %%@state index running "Build index"
  %%@state filters running "Draw filters"
  %%@state ranking running "Tune ranking"

  %%@step report "One worker reports its work while the other two continue" for 4500ms
  %%@send ranking -> board "Ready"
  %%@state ranking waiting "Needs a review"
  %%@state board running "Review held"
  %%@then
  %%@send board -> lead "Review"
  %%@state lead running "Read changes"

  %%@step merge "Search lead approves and Foreman passes the approval on" for 4000ms
  %%@send lead -> board "Approve"
  %%@state lead running "Supervising"
  %%@state board running "Approval received"
  %%@then
  %%@send board -> ranking "Merge"
  %%@state ranking done "Merged"
  %%@state board running "Two tasks"
```
