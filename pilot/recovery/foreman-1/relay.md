```mermaid
flowchart LR
  lead[Release lead] --> board[Foreman daemon]
  board --> guide[user-guide]
  board --> schema[api-schema]
  board --> load[load-tests]

  %%@relay 1
  %%@kind lead client
  %%@kind guide worker
  %%@kind schema worker
  %%@kind load worker
  %%@rows board guide schema load
  %%@poster finish

  %%@step start "Release lead starts three tasks and Foreman dispatches them" for 4000ms
  %%@send lead -> board "Start"
  %%@state board running "Three tasks"
  %%@state lead running "Supervising"
  %%@then
  %%@send board -> guide "Task"
  %%@send board -> schema "Task"
  %%@send board -> load "Task"
  %%@state guide running "Write guide"
  %%@state schema running "Update schema"
  %%@state load running "Measure load"

  %%@step held "One worker asks a question while the other two continue" for 4500ms
  %%@send guide -> board "Ask"
  %%@state guide waiting "Needs an answer"
  %%@state board running "Question held"
  %%@then
  %%@send board -> lead "Question"
  %%@state lead running "Review question"

  %%@step resume "Release lead answers and Foreman passes the answer on" for 4000ms
  %%@send lead -> board "Skip it"
  %%@state lead running "Supervising"
  %%@state board running "Answer received"
  %%@then
  %%@send board -> guide "Stop"
  %%@state guide done "Skipped"
  %%@state board running "Two tasks"

  %%@step finish "Two workers finish their tasks" for 2400ms
  %%@state schema done
  %%@state load done
  %%@state board done "Tasks closed"
```
