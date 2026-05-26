/* =============================================
   Monster Mayhem — hexgrid.js
   All game logic lives here. No server-side code.
   ============================================= */

// ─────────────────────────────────────────────
// 1. CONFIGURATION
//    Change these values to tweak the grid size
//    and hex dimensions.
// ─────────────────────────────────────────────
const COLS       = 10;   // number of hexagon columns
const ROWS       = 10;   // number of hexagon rows
const HEX_SIZE   = 30;   // radius (centre to corner) in pixels
const ORIGIN_X   = 40;   // left padding before the first hex
const ORIGIN_Y   = 36;   // top  padding before the first hex

// Colours — kept in JS so they match the CSS variables
const COLOUR_FILL     = '#1a1a3a';
const COLOUR_STROKE   = '#3a3a7a';
const COLOUR_HOVER    = 'rgba(0, 255, 204, 0.26)';
const COLOUR_SELECTED = '#ff3d6e';
const COLOUR_MONSTER  = '👾';   // emoji drawn on selected hex

// ─────────────────────────────────────────────
// 2. CANVAS SETUP
//    Get the <canvas> element and its 2D drawing
//    context, which gives us drawing methods.
// ─────────────────────────────────────────────
const canvas  = document.getElementById('board');
const ctx     = canvas.getContext('2d');

// UI elements for the info bar
const selectedInfo = document.getElementById('selected-info');
const coordInfo    = document.getElementById('coord-info');

// ─────────────────────────────────────────────
// 3. HEX MATH
//
//    We use the "flat-top" hex layout (pointy
//    sides left/right, flat sides top/bottom
//    — actually we use POINTY-top: flat sides
//    left/right). Each hex's pixel centre is
//    calculated with offset coordinates (col, row).
//
//    For a POINTY-TOP hex with "odd-row" offset:
//      x = ORIGIN_X + col * (√3 * HEX_SIZE)
//            + (row % 2 === 1 ? √3/2 * HEX_SIZE : 0)
//      y = ORIGIN_Y + row * (1.5 * HEX_SIZE)
//
//    The offset on odd rows is what "staggers"
//    every other row to make the hexagons connect
//    without gaps.
// ─────────────────────────────────────────────

/**
 * hexCenter(col, row)
 * Returns the pixel centre {x, y} of a hex at
 * grid position (col, row).
 */
function hexCenter(col, row) {
  const w = Math.sqrt(3) * HEX_SIZE;          // width  of one hex
  const h = 1.5 * HEX_SIZE;                   // vertical step between rows

  const offsetX = (row % 2 === 1) ? w / 2 : 0; // stagger odd rows

  return {
    x: ORIGIN_X + col * w + offsetX,
    y: ORIGIN_Y + row * h
  };
}

/**
 * hexCorners(cx, cy)
 * Returns the 6 corner points of a pointy-top
 * hexagon centred at (cx, cy).
 *
 * For a pointy-top hex, angle of corner i is:
 *   60° * i − 30°   (in degrees)
 */
function hexCorners(cx, cy) {
  const corners = [];
  for (let i = 0; i < 6; i++) {
    const angleDeg = 60 * i - 30;
    const angleRad = (Math.PI / 180) * angleDeg;
    corners.push({
      x: cx + HEX_SIZE * Math.cos(angleRad),
      y: cy + HEX_SIZE * Math.sin(angleRad)
    });
  }
  return corners;
}

/**
 * drawHex(col, row, fillColour, strokeColour)
 * Draws a single hexagon at (col, row) with the
 * given fill and stroke colours.
 */
function drawHex(col, row, fillColour, strokeColour) {
  const { x, y } = hexCenter(col, row);
  const corners   = hexCorners(x, y);

  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);        // move to first corner
  for (let i = 1; i < 6; i++) {
    ctx.lineTo(corners[i].x, corners[i].y);       // draw to each corner
  }
  ctx.closePath();                                 // connect last to first

  ctx.fillStyle   = fillColour;
  ctx.fill();
  ctx.strokeStyle = strokeColour;
  ctx.lineWidth   = 1.5;
  ctx.stroke();
}

// ─────────────────────────────────────────────
// 4. STATE
//    We store which hex is hovered and which is
//    selected in plain variables.
// ─────────────────────────────────────────────
let hoveredHex  = null;   // { col, row } or null
let selectedHex = null;   // { col, row } or null

// ─────────────────────────────────────────────
// 5. RENDERING
//    drawBoard() clears the canvas and redraws
//    every hexagon with the right colour based
//    on the current state.
// ─────────────────────────────────────────────
function drawBoard() {
  // Clear the whole canvas before redrawing
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {

      // Decide colour based on state
      let fill   = COLOUR_FILL;
      let stroke = COLOUR_STROKE;

      const isSelected = selectedHex &&
                         selectedHex.col === col &&
                         selectedHex.row === row;

      const isHovered  = hoveredHex &&
                         hoveredHex.col === col &&
                         hoveredHex.row === row;

      if (isSelected) {
        fill   = COLOUR_SELECTED;
        stroke = '#ff7090';
      } else if (isHovered) {
        fill   = COLOUR_HOVER;
        stroke = '#00ffcc';
      }

      drawHex(col, row, fill, stroke);

      // Draw monster emoji on selected hex
      if (isSelected) {
        const { x, y } = hexCenter(col, row);
        ctx.font      = `${HEX_SIZE * 0.9}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(COLOUR_MONSTER, x, y);
      }
    }
  }
}

// ─────────────────────────────────────────────
// 6. HIT DETECTION
//    When the user moves or clicks the mouse we
//    need to know WHICH hexagon they are on.
//
//    We use a simple approach:
//    Loop over every hex and test whether the
//    click point is inside it using the canvas
//    isPointInPath() method.
// ─────────────────────────────────────────────

/**
 * getHexAtPoint(px, py)
 * Returns { col, row } of the hex under pixel
 * (px, py), or null if none.
 */
function getHexAtPoint(px, py) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const { x, y } = hexCenter(col, row);
      const corners   = hexCorners(x, y);

      // Build the hex path
      const path = new Path2D();
      path.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 6; i++) {
        path.lineTo(corners[i].x, corners[i].y);
      }
      path.closePath();

      if (ctx.isPointInPath(path, px, py)) {
        return { col, row };
      }
    }
  }
  return null;
}

// ─────────────────────────────────────────────
// 7. EVENT LISTENERS
//    mousemove → update hover state
//    click     → update selected state
// ─────────────────────────────────────────────

/**
 * getCanvasPoint(event)
 * Converts a mouse event to canvas coordinates,
 * accounting for any CSS scaling of the canvas.
 */
function getCanvasPoint(event) {
  const rect   = canvas.getBoundingClientRect();
  const scaleX = canvas.width  / rect.width;
  const scaleY = canvas.height / rect.height;
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top)  * scaleY
  };
}

// Mouse move — update hover
canvas.addEventListener('mousemove', function(event) {
  const { x, y } = getCanvasPoint(event);
  const hex = getHexAtPoint(x, y);

  // Only redraw if the hovered hex has changed
  const changed = (hex === null && hoveredHex !== null) ||
                  (hex !== null && hoveredHex === null) ||
                  (hex !== null && hoveredHex !== null &&
                   (hex.col !== hoveredHex.col || hex.row !== hoveredHex.row));

  if (changed) {
    hoveredHex = hex;
    drawBoard();
  }

  // Update info bar
  if (hex) {
    coordInfo.textContent = `col ${hex.col}, row ${hex.row}`;
  } else {
    coordInfo.textContent = '';
  }
});

// Mouse leave — clear hover when cursor leaves canvas
canvas.addEventListener('mouseleave', function() {
  hoveredHex = null;
  coordInfo.textContent = '';
  drawBoard();
});

// Click — select or deselect
canvas.addEventListener('click', function(event) {
  const { x, y } = getCanvasPoint(event);
  const hex = getHexAtPoint(x, y);

  if (!hex) return;  // clicked outside all hexes

  const alreadySelected = selectedHex &&
                          selectedHex.col === hex.col &&
                          selectedHex.row === hex.row;

  if (alreadySelected) {
    // Deselect: clicking the same hex again removes the monster
    selectedHex = null;
    selectedInfo.textContent = 'No hex selected';
  } else {
    // Select the new hex
    selectedHex = hex;
    selectedInfo.textContent =
      `Monster at col ${hex.col}, row ${hex.row}`;
  }

  drawBoard();
});

// ─────────────────────────────────────────────
// 8. INITIALISE
//    Draw the board for the first time when the
//    page loads.
// ─────────────────────────────────────────────
drawBoard();