```mermaid
flowchart LR
  lead[Mobile lead] --> board[Foreman daemon]
  board --> signin[sign-in]
  board --> camera[camera-roll]
  board --> push[push-alerts]

  %%@relay 1
  %%@kind lead client
  %%@kind signin worker
  %%@kind camera worker
  %%@kind push worker
  %%@rows board signin camera push
  %%@poster reassign

  %%@step start "Mobile lead starts three tasks through Foreman" for 3200ms
  %%@send lead -> board "Start"
  %%@state board running "Three tasks"
  %%@state lead running "Supervising"

  %%@step assign "Foreman dispatches three independent tasks" for 3200ms
  %%@send board -> signin "Task"
  %%@send board -> camera "Task"
  %%@send board -> push "Task"
  %%@state signin running "Fix sign-in"
  %%@state camera running "Import photos"
  %%@state push running "Send alerts"

  %%@step failure "One worker gives up while the other two continue" for 4500ms
  %%@send camera -> board "Error"
  %%@state camera failed "Build broken"
  %%@state board running "Failure held"
  %%@then
  %%@send board -> lead "Failure"
  %%@state lead running "Choose next step"

  %%@step reassign "Mobile lead moves the task and Foreman passes it on" for 4000ms
  %%@send lead -> board "Reassign"
  %%@state lead running "Supervising"
  %%@state board running "Task moving"
  %%@then
  %%@send board -> push "Take over"
  %%@state push running "Alerts and photos"
  %%@state board running "Two tasks"
```
