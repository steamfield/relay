# Every mindmap in Mermaid's documentation

The 15 examples from `packages/docs/syntax/mindmap.md` at @mermaid-js/core@13.0.0, under Mermaid's license in this folder. They keep Mermaid's fences, which `docsExamples` in `tests/pictures-fixtures.mjs` reads. `tests/pictures-cases.test.mjs` draws them all.

## An example of a mindmap.

```mermaid
mindmap
  root((mindmap))
    Origins
      Long history
      ::icon(fa fa-book)
      Popularisation
        British popular psychology author Tony Buzan
    Research
      On effectiveness<br/>and features
      On Automatic creation
        Uses
            Creative techniques
            Strategic planning
            Argument mapping
    Tools
      Pen and paper
      Mermaid

```

## Syntax

```mermaid
mindmap
Root
    A
      B
      C
```

## Square

```mermaid-example
mindmap
    id[I am a square]
```

## Rounded square

```mermaid-example
mindmap
    id(I am a rounded square)
```

## Circle

```mermaid-example
mindmap
    id((I am a circle))
```

## Bang

```mermaid-example
mindmap
    id))I am a bang((
```

## Cloud

```mermaid-example
mindmap
    id)I am a cloud(
```

## Hexagon

```mermaid-example
mindmap
    id{{I am a hexagon}}
```

## Default

```mermaid-example
mindmap
    I am the default shape
```

## Coloring by depth (v12.2.0+)

```mermaid-example
---
config:
  mindmap:
    colorBy: depth
---
mindmap
  root((mindmap))
    origins{{Origins}}
      history[Long history]
        Popularisation
        British popular psychology author Tony Buzan
    research{{Research}}
      uses[Uses]
        Creative techniques
```

```mermaid-example
---
config:
  theme: base
  mindmap:
    colorBy: depth
  themeVariables:
    git0: '#374151'
    gitBranchLabel0: '#ffffff'
    cScaleLabel0: '#ffffff'
    cScale1: '#bfdbfe'
    cScaleLabel1: '#172554'
    cScale2: '#bbf7d0'
    cScaleLabel2: '#14532d'
    cScale3: '#fde68a'
    cScaleLabel3: '#451a03'
---
mindmap
  root((mindmap))
    origins{{Origins}}
      history[Long history]
        Popularisation
        British popular psychology author Tony Buzan
    research{{Research}}
      uses[Uses]
        Creative techniques
```

## Icons

```mermaid-example
mindmap
    Root
        A
        ::icon(fa fa-book)
        B(B)
        ::icon(fa fa-skull)
```

## Classes

```mermaid-example
mindmap
    Root
        A[A]
        :::urgent large
        B(B)
        C
```

## Unclear indentation

```mermaid
mindmap
Root
    A
        B
      C
```

## Markdown Strings

```mermaid-example
mindmap
    id1["`**Root** with
a second line
Unicode works too: 🤓`"]
      id2["`The dog in **the** hog... a *very long text* that wraps to a new line`"]
      id3[Regular labels still works]
```
