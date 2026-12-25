# A photo upload

```mermaid
flowchart LR
  phone[Phone] --> uploads[Uploads]
  uploads --> photos[(Photos)]
  uploads -.-> resizer[Resizer]
  resizer -.-> photos

  %%@relay 1
  %%@view photo "A photo upload"
  %%@kind phone client
  %%@kind resizer worker
  %%@poster send
  %%@step send "You add a photo, and your phone waits"
  %%@send phone -> uploads "Photo"
  %%@state phone waiting "For the upload"
  %%@state uploads running
  %%@step saved "The photo is safe, so your phone can move on"
  %%@send uploads -> photos
  %%@send uploads -> resizer
  %%@then
  %%@send uploads -> phone
  %%@state phone done "Saved"
  %%@state uploads done
  %%@state resizer running
  %%@step resize "The small copies follow, and nobody waits for them"
  %%@send resizer -> photos
  %%@state resizer done
```
