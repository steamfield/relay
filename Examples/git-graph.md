# How did the shop add gift wrapping?

The team tried gift wrapping on a separate copy of the checkout called `gifts`.
Meanwhile, they fixed a mistake in the delivery fee on `main`, the live version.
Where the lines meet, gift wrapping goes live with the correct delivery fee.

```mermaid
gitGraph
  commit id: "Checkout"
  branch gifts
  commit id: "Gift wrap"
  checkout main
  commit id: "Fix fee"
  checkout gifts
  commit id: "Gift note"
  checkout main
  merge gifts tag: "Live"
  %%@relay 1
```
