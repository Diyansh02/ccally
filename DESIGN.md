# CCAlly design system

The same room as DCFella with different light: a large condensed serif title, one physical object, soft morning colour, and nothing else.

## The rule for every screen
Show one thing. Home has two folders. A lesson has one page. A sheet has one chart and one sentence.

## Type
| Role | Face |
|---|---|
| Titles, page numbers, folder labels | Libre Caslon Condensed, first letter enlarged |
| Everything else, figures included | Schibsted Grotesk |
| The full table | Calibri where installed, like the template |

## Colour
| Name | Hex | Job |
|---|---|---|
| Ink / paper | #1B1A17 / #FFFDF8 | Text and pages |
| Lilac, mint, peach | #B9A6E8, #8FD0BC, #F4AE8B | Slow, steady and fast in Learn |
| Berry | #8C3A5E | Build |
| Teal | #2F7F86 | Fix the table |
| Input blue | #1F55A5 | Cells the reader can change |
| Template navy, yellow, orange | #173A6A, #FFFF00, #E89A2D | The full table and the exports only |

`--folder` is the open room's colour, and `--on` is the text colour that is readable on it.

## Objects
- `scene.js`: the two home folders. Build has a balance scale, Learn has a street of houses.
- `guide.js`: Ally, with a bob and a bow that takes the folder's colour. Glasses in Build, a beret in Fix the table.
- `kit.js`: the mark, the studio light and the palette.

## Charts (`viz.js`)
Columns (with an optional dashed line for the median), steps, slices and a small table. Hatching means an amount taken away, black means the result. Every value is written on the chart.

## Marks in a table
Blue is an input, black is a formula. Red in brackets is below zero. An orange dot means "check this". The company being valued is yellow. Average and Median are orange.

## Motion
Folders fall in once on load, lean toward the pointer and open into the page. Interface motion is under 350ms. With reduced motion, everything appears in place.
