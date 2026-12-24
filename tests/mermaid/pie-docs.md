# Every pie chart in Mermaid's documentation

The 2 examples from `packages/docs/syntax/pie.md` at @mermaid-js/core@13.0.0, under Mermaid's license in this folder. They keep Mermaid's `mermaid-example` fences, which `docsExamples` in `tests/pictures-fixtures.mjs` reads. `tests/pictures-cases.test.mjs` draws them all.

## Pie chart diagrams

```mermaid-example
pie title Pets adopted by volunteers
    "Dogs" : 386
    "Cats" : 85
    "Rats" : 15
```

## Example

```mermaid-example
---
config:
  pie:
    textPosition: 0.5
    donutHole: 0.2
    highlightSlice: Potassium
  themeVariables:
    pieOuterStrokeWidth: "5px"
---
pie showData
    title Key elements in Product X
    "Calcium" : 42.96
    "Potassium" : 50.05
    "Magnesium" : 10.01
    "Iron" :  5
```
