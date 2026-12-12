
import React from "react";
import Phaser from "phaser";
import notation from "../data/notation";
import SparseTrack from "../data/SparseTrack";
import useSize from '@react-hook/size'



function assertSupported(instruments, tracks, config) {
  if (!Array.isArray(instruments)) {
    throw new Error("PhaserPattern: instruments must be an array");
  }

  if (!tracks || typeof tracks !== "object") {
    throw new Error("PhaserPattern: tracks must be an object");
  }

  if (!config) {
    throw new Error("PhaserPattern: config is required");
  }

  const trackValues = Object.values(tracks);

  for (const track of trackValues) {
    if (!track || typeof track.isSparse !== "function" || !track.isSparse()) {
      throw new Error("PhaserPattern only supports sparse tracks");
    }
  }

  for (const instrument of instruments) {
    if (!Array.isArray(instrument) || !instrument[1]) {
      throw new Error("PhaserPattern: invalid instrument definition");
    }

    for (const trackID of Object.keys(instrument[1])) {
      if (!tracks[trackID]) {
        throw new Error(`PhaserPattern: missing track "${trackID}"`);
      }
    }
  }
}

function splitTracksIntoLines(instrument, trackDict, lineResolution) {
  const exampleTrack = Object.values(trackDict)[0];

  if (!exampleTrack) return [];

  if (!(lineResolution > 0)) {
    throw new Error("lineResolution must be greater than zero");
  }

  const totalLines = Math.ceil(exampleTrack.length() / lineResolution);
  const result = [];

  for (let lineIndex = 0; lineIndex < totalLines; lineIndex++) {
    const lineStart = lineResolution * lineIndex;
    const lineEnd = Math.min(
      lineStart + lineResolution,
      exampleTrack.length()
    );

    const lineSize = lineEnd - lineStart;

    const tracksInRange = Object.fromEntries(
      Object.keys(instrument).map((trackID) => {
        const pv = trackDict[trackID].findPVInRange(lineStart, lineEnd);

        return [
          trackID,
          new SparseTrack(
            pv.map(([position]) => position - lineStart),
            lineSize,
            pv.map(([, velocity]) => velocity)
          )
        ];
      })
    );

    result.push(tracksInRange);
  }

  return result;
}

function countTrackRepeats(tracksByLine) {
  const repeats = {};
  let lineIndex = 0;

  while (lineIndex < tracksByLine.length) {
    let count = 1;
    const baseTracks = tracksByLine[lineIndex];

    for (
      let compareIndex = lineIndex + 1;
      compareIndex < tracksByLine.length;
      compareIndex++
    ) {
      const compareTracks = tracksByLine[compareIndex];

      const equal = Object.keys(baseTracks).every((trackID) =>
        baseTracks[trackID].equals(compareTracks[trackID], false)
      );

      if (!equal) break;
      count++;
    }

    repeats[lineIndex] = count;
    lineIndex += count;
  }

  return repeats;
}

function appendSegment(segments, text, underline = false) {
  if (text === "" || text == null) return;

  segments.push({
    text: String(text),
    underline
  });
}

function formatInstrumentLines(instrument, tracks, resolution, config, prefix) {
  const tracksByLine = splitTracksIntoLines(
    instrument,
    tracks,
    config.lineResolution
  );

  if (tracksByLine.length === 0) return [];

  const repeatMatrix = config.expandRepeatedLines
    ? Object.fromEntries(tracksByLine.map((_, i) => [i, 1]))
    : countTrackRepeats(tracksByLine);

  const showRepeatCount = Object.values(repeatMatrix).some((n) => n > 1);

  const notesInBeat = config.beatResolution / resolution;

  const candidateResolution =
    notesInBeat === 3
      ? config.beatResolution / 2
      : notesInBeat === 4
        ? config.beatResolution / 3
        : null;

  const useAlternativeResolution =
    config.smartTupletFormatting &&
    candidateResolution !== null &&
    Number.isInteger(candidateResolution) &&
    candidateResolution % resolution !== 0;

  const tupletMarker =
    notesInBeat === 4 ? "3 " : notesInBeat === 3 ? "2 " : "";

  const rows = [];

  function makeRow(lineIndex, lineRepeats, rowPrefix, numberMarker) {
    const lineTracks = tracksByLine[lineIndex];
    const exampleTrack = Object.values(lineTracks)[0];

    const lineStart = config.lineResolution * lineIndex;
    const lineEnd = Math.min(
      lineStart + config.lineResolution,
      exampleTrack.length()
    );

    const lineSize = lineEnd - lineStart;
    const beatsOnLine = lineSize / config.beatResolution;
    const lastBeat = Math.ceil(beatsOnLine) - 1;

    const segments = [];

    appendSegment(segments, rowPrefix);
    appendSegment(segments, config.lineMark);

    for (let beat = 0; beat < Math.ceil(beatsOnLine); beat++) {
      const beatStart = beat * config.beatResolution;
      const beatEnd = Math.min(beat + 1, beatsOnLine) *
        config.beatResolution;

      const notesInThisBeat = (beatEnd - beatStart) / resolution;

      let renderedBeat;

      if (numberMarker) {
        renderedBeat = {
          content: [
            ((beat + 1) % 10).toString(),
            ...Array(Math.max(0, notesInThisBeat - 1)).fill(
              config.numberRestMark
            )
          ],
          alternative: false
        };
      } else {
        renderedBeat = notation.formatBeatSparse(
          instrument,
          lineTracks,
          config.restMark,
          config.undefinedMark,
          resolution,
          useAlternativeResolution ? candidateResolution : null,
          beatStart,
          beatEnd
        );
      }

      for (const character of renderedBeat.content) {
        appendSegment(
          segments,
          character,
          Boolean(renderedBeat.alternative)
        );
      }

      if (
        useAlternativeResolution &&
        renderedBeat.alternative
      ) {
        appendSegment(segments, tupletMarker);
      }

      if (config.showBeatMark && beat !== lastBeat) {
        appendSegment(segments, config.beatMark);
      }
    }

    appendSegment(segments, config.lineMark);

    if (!numberMarker && showRepeatCount) {
      appendSegment(segments, `x${lineRepeats}`);
    }

    return segments;
  }

  const prefixIndent = prefix ? " ".repeat(prefix.length) : "";

  if (config.showBeatNumbers) {
    rows.push(
      makeRow(0, tracksByLine.length, prefixIndent, true)
    );
  }

  for (const [lineIndexString, lineRepeats] of Object.entries(repeatMatrix)) {
    const lineIndex = Number(lineIndexString);

    rows.push(
      makeRow(
        lineIndex,
        lineRepeats,
        lineIndex === 0 ? prefix : prefixIndent,
        false
      )
    );
  }

  return rows;
}
/*

  {

    static DEFAULT_FORMAT_CONFIG = {
      "restMark" : "-",
      "beatMark" : "|",
      "undefinedMark" : "?",
      "lineMark" : "|",
      "numberRestMark" : "-",
      "beatResolution" : 48,
      "showBeatMark" : true,
      "showBeatNumbers" : true,
      "hideEmptyParts": true,
      "hideMutedParts": true,
      "expandRepeatedLines": false,
      "smartTupletFormatting": true,
      "compactDisplay" : false,
      // lineResolution is typically determined on a per-pattern basis
      // however it used to be in here, and some tests still rely on this
      "lineResolution" : 48 * 8
    };

*/
function overrideConfigForRender(config)
{
  return Object.assign(
    {},
    config,
    {
      "restMark" : " ",
      "beatMark" : " ",
      "lineMark" : " ",
      "showBeatNumbers" : false,
      "expandRepeatedLines": true
    }
  );
}

function preparePattern({ instruments, tracks, config, patternLength }) {
  assertSupported(instruments, tracks, config);

  const renderConfig = overrideConfigForRender(config);
  const hidden = instruments.map((instrument) => {
    const muted = renderConfig.hideMutedParts && instrument[3]?.muted;
    const empty =
      renderConfig.hideEmptyParts &&
      Object.keys(instrument[1]).every((trackID) => tracks[trackID].empty());
    return Boolean(muted || empty);
  });

  const visibleIndices = instruments
    .map((_, index) => index)
    .filter((index) => !hidden[index]);

  const allTracks = Object.values(tracks);
  const lanes = visibleIndices.map((index) => {
    const instrument = instruments[index];
    const resolution = renderConfig.useIndividualResolution
      ? renderConfig.individualResolutions[index].resolution
      : renderConfig.primaryResolution;

    if (!(resolution > 0)) {
      throw new Error("Instrument resolution must be greater than zero");
    }

    notation.validateRenderSetup(
      instrument[1], allTracks, resolution, renderConfig
    );

    return {
      name: instrument[2]?.shortName || instrument[0],
      rows: formatInstrumentLines(
        instrument[1], tracks, resolution, renderConfig, ""
      )
    };
  });

  return { lanes, length: patternLength };
}

const FONT_SIZE = 35;
const LINE_HEIGHT = 42;
const LANE_GAP = 18;
const TILE_GAP = 36;
const BACKGROUND_COLOR = "#111820";
const PALETTE = {
  background: 0x111820,
  panel: 0x1b2731,
  panelBorder: 0x344653,
  text: "#e5edf0",
  muted: "#8da2ad",
  accent: "#79dfbd",
  separator: 0x344653,
};

const FONT_OPTIONS = [
  { id: "share", label: "SHARE TECH", family: '"Share Tech Mono", monospace' },
  { id: "sono", label: "SONO", family: '"Sono", monospace' },
  { id: "vt", label: "VT323", family: '"VT323", monospace' },
];

const EFFECT_OPTIONS = [
  { id: "clean", label: "CLEAN" },
  { id: "glow", label: "GLOW" },
  { id: "shadow", label: "SHADOW" },
  { id: "outline", label: "OUTLINE" },
];

class PatternScene extends Phaser.Scene {
  constructor() {
    super({ key: "PatternScene" });
    this.scrollOffset = 0;
    this.tileWidth = 1;
    this.scrollSpeed = 42;
    this.model = { lanes: [] };
    this.fontId = "share";
    this.effectId = "glow";
  }

  create() {
    this.cameras.main.setBackgroundColor(BACKGROUND_COLOR);
    this.notationContainer = this.add.container(0, 0);
    this.overlayContainer = this.add.container(0, 0);

    if (this.portrait) {
      this.rotationRoot = this.add.container(this.screenWidth, 0);
      this.rotationRoot.setRotation(Math.PI / 2);
      this.rotationRoot.add([this.notationContainer, this.overlayContainer]);
    }

    this.input.on("gameobjectdown", (_pointer, gameObject) => {
      if (gameObject?.controlType === "font") {
        this.fontId = gameObject.controlValue;
        this.drawModel(this.model);
      } else if (gameObject?.controlType === "effect") {
        this.effectId = gameObject.controlValue;
        this.drawModel(this.model);
      }
    });

    this.sceneReady = true;
    this.drawModel(this.model);
    if (this.onReady) this.onReady(this);
  }

  setModel(model) {
    this.model = model;
    if (this.sceneReady) this.drawModel(model);
  }

  setTimeParameters({patternTime, time, bpm})
  {
    this.lastSyncPatternTime = patternTime;
    this.lastSyncAbsTime = time;
    this.lastSyncBpm = bpm;
  }

  getFont() {
    return FONT_OPTIONS.find((font) => font.id === this.fontId) || FONT_OPTIONS[0];
  }

  styleText(text, style) {
    if (this.effectId === "glow") {
      text.setShadow(0, 0, "#55e2b3", 5, false, true);
    } else if (this.effectId === "shadow") {
      text.setShadow(2, 3, "#000000", 4, false, true);
    } else if (this.effectId === "outline") {
      text.setStroke("#79dfbd", 1.25);
    }
    return text;
  }

  addControlButton(x, y, label, type, value, selected, width) {
    const fill = selected ? 0x29483f : PALETTE.panel;
    const stroke = selected ? 0x79dfbd : PALETTE.panelBorder;
    const bg = this.add.rectangle(x, y, width, 27, fill, 1)
      .setStrokeStyle(1, stroke, 1)
      .setInteractive({ useHandCursor: true });
    bg.controlType = type;
    bg.controlValue = value;

    const text = this.add.text(x, y, label, {
      fontFamily: '"Share Tech Mono", monospace',
      fontSize: "11px",
      color: selected ? "#a4f1d5" : PALETTE.muted,
      padding: { x: 0, y: 0 },
    }).setOrigin(0.5);
    text.setInteractive({ useHandCursor: true });
    text.controlType = type;
    text.controlValue = value;
    this.overlayContainer.add([bg, text]);
  }

  drawControlPanel(width) {
    const x = width - 580;
    const y = 86;
    const panelWidth = Math.min(width - 28, 580);
    const panelHeight = 86;
    const panel = this.add.rectangle(
      x + panelWidth / 2, y + panelHeight / 2,
      panelWidth, panelHeight, PALETTE.panel, 0.96
    ).setOrigin(0.5).setStrokeStyle(1, PALETTE.panelBorder, 0.9);
    this.overlayContainer.add(panel);

    const heading = this.add.text(x + 12, y + 8, "TYPE / RENDER", {
      fontFamily: '"Share Tech Mono", monospace',
      fontSize: "10px",
      color: PALETTE.muted,
      letterSpacing: 1,
    });
    this.overlayContainer.add(heading);

    const fontGap = 6;
    const fontWidths = [96, 65, 65];
    let cursor = x + 12;
    const fontY = y + 35;
    FONT_OPTIONS.forEach((font, index) => {
      const w = fontWidths[index];
      this.addControlButton(
        cursor + w / 2, fontY, font.label, "font", font.id,
        this.fontId === font.id, w
      );
      cursor += w + fontGap;
    });

    cursor = x + 12;
    const effectY = y + 67;
    EFFECT_OPTIONS.forEach((effect) => {
      const w = effect.id === "shadow" ? 60 : effect.id === "outline" ? 54 : 50;
      this.addControlButton(
        cursor + w / 2, effectY, effect.label, "effect", effect.id,
        this.effectId === effect.id, w
      );
      cursor += w + 5;
    });
  }

  drawModel(model) {
    this.notationContainer.removeAll(true);
    this.overlayContainer.removeAll(true);

    const width = this.logicalWidth;
    const height = this.logicalHeight;
    if (!(width > 0) || !(height > 0)) return;

    this.drawControlPanel(width);

    if (!model.lanes.length) {
      this.tileWidth = 1;
      this.scrollOffset = 0;
      this.beatWidth = 1;
      return;
    }

    const topInset = 116;
    const laneHeights = model.lanes.map(
      (lane) => Math.max(1, lane.rows.length) * LINE_HEIGHT + LANE_GAP
    );
    const totalHeight = laneHeights.reduce((sum, value) => sum + value, 0);
    let laneY = topInset + Math.max(8, (height - topInset - totalHeight) / 2);

    const laneLayouts = model.lanes.map((lane, index) => {
      const layout = { lane, y: laneY, height: laneHeights[index] };
      laneY += laneHeights[index];
      return layout;
    });

    const selectedFont = this.getFont();
    const textStyle = {
      fontFamily: selectedFont.family,
      fontSize: `${FONT_SIZE}px`,
      color: PALETTE.text,
      padding: { x: 0, y: 0 },
    };

    const barX = width * this.barPosition;
    // this should only ever run once, so while loop seems acceptable
    // though this definitely feels like we could right a one-liner
    while (this.scrollOffset > barX)
    {
      this.scrollOffset -= nextTileWidth;
    }
    const drawTile = (offsetX) => {
      let widest = 0;
      // using the old value? FIXME?
      let currentBeat = false;
      if (this.scrollOffset !== undefined && this.tileWidth !== undefined)
      {
        const realPatternStartPosition = (offsetX - barX) - this.scrollOffset;
        if (offsetX === barX)
        {
          console.log({realPatternStartPosition, offsetX, barX, scrollPosition: this.scrollPosition});
        }
        currentBeat = (realPatternStartPosition >= -this.tileWidth) && (realPatternStartPosition <= (2 * this.beatWidth));
      }
      laneLayouts.forEach(({ lane, y }) => {
        lane.rows.forEach((segments, rowIndex) => {
          // todo: i don't fully understand
          // I think we constantly redraw all tiles on every update
          // but it looks like we then, just move the whole container
          let x = offsetX;
          const rowY = y + rowIndex * LINE_HEIGHT;
          segments.forEach((segment) => {
            if (!segment.text) return;
            const style = { ...textStyle };
            if (segment.underline) {
              style.underline = { color: PALETTE.accent, thickness: 1 };
            }
            const text = this.add.text(x, rowY, segment.text, style);
            text.setOrigin(0, 0);
            if (currentBeat)
            {
              text.setShadow(0, 0, "#e05a25", 5, false, true);
            }
            else
            {
              this.styleText(text, style);
            }
            this.notationContainer.add(text);
            x += text.width;
          });
          widest = Math.max(widest, x - offsetX);
        });
      });
      return widest;
    };
    const measuredWidth = drawTile(barX);
    const nextTileWidth = Math.max(1, measuredWidth + TILE_GAP);
    // TODO: +2 seems wrong? Surely Math.ceil covers it?
    const copies = Math.ceil(width / nextTileWidth) + 2;
    for (let i = 1; i < copies; i++) {
      // todo: skip if forever-offscreen? I suppose things can't be forever off-screen?
      drawTile(barX + (i* nextTileWidth));
    }
    // this.scrollOffset %= nextTileWidth;
    this.tileWidth = nextTileWidth;
    this.beatWidth = nextTileWidth / (model.length / 48.0);
    this.notationContainer.x = -this.scrollOffset;

    // Fine separators establish track lanes without boxing in the notation.
    const separators = this.add.graphics();
    separators.lineStyle(1, PALETTE.separator, 0.78);
    laneLayouts.forEach(({ y, height: laneHeight }) => {
      separators.lineBetween(
        12, y + laneHeight - LANE_GAP / 2,
        width - 12, y + laneHeight - LANE_GAP / 2
      );
    });
    this.overlayContainer.add(separators);

    // Keep the lane label attached to the fixed reading position, but avoid
    // the previous opaque full-height strip through the scrolling notation.
    const labelTexts = laneLayouts.map(({ lane, y, height: laneHeight }) => {
      const label = this.add.text(
        barX, y + laneHeight / 2, lane.name.toUpperCase(), {
          fontFamily: '"Sono", monospace',
          fontSize: "12px",
          color: PALETTE.accent,
          backgroundColor: "#17242b",
          padding: { x: 7, y: 5 },
        }
      );
      label.setOrigin(0.5, 0.5);
      this.overlayContainer.add(label);
      return label;
    });

    const marker = this.add.graphics();
    marker.lineStyle(1, 0x79dfbd, 0.72);
    marker.lineBetween(barX, topInset - 5, barX, height - 12);
    marker.fillStyle(0x79dfbd, 1);
    marker.fillTriangle(barX - 5, topInset - 5, barX + 5, topInset - 5, barX, topInset + 2);
    marker.fillTriangle(barX - 5, height - 12, barX + 5, height - 12, barX, height - 19);
    this.overlayContainer.add(marker);
    this.overlayContainer.bringToTop(marker);
    labelTexts.forEach((label) => this.overlayContainer.bringToTop(label));
  }

  update(_time, delta) {
    if (!this.notationContainer || this.tileWidth <= 0) return;
    if (this.patternTime === null)
    {
      this.scrollOffset = 0;
      this.notationContainer.x = 0;
      return;
    }

    // console.log({})
    const currentAbsTime = Date.now()/1000.0;
    const lastSyncAbsTime = this.lastUpdateTime/1000.0;
    // let's pretend that this includes pattern loops,
    // so we don't have to deal with it
    // maybe, because we repeat the pattern, this will be invisible?
    const lastSyncPatternTime = this.patternTime;
    const lastSyncBpm = this.tempo;

    const timeSinceLastSync = (currentAbsTime - lastSyncAbsTime);
    // console.log({lastUpdateTime: this.lastUpdateTime, patternTime: this.patternTime, timeSinceLastSync})
    // todo: this won't deal with varying bpm correctly.
    // perhaps, we can just ignore it?
    const targetPatternTime = lastSyncPatternTime + 48 * (timeSinceLastSync * (lastSyncBpm / 60.0));
    const targetPatternBeats = targetPatternTime/48.0;
    // this is what the ai wrote originally
    {
      // this.scrollOffset =
      //    (this.scrollOffset + (this.scrollSpeed * delta) / 1000) % this.tileWidth;
      // this.notationContainer.x = -this.scrollOffset;
    }
    {
      const width = this.logicalWidth;
      const barX = width * this.barPosition;
      // console.log({beatWidth: this.beatWidth, lastSyncBpm, targetPatternBeats, timeSinceLastSync});

      this.scrollOffset = (targetPatternBeats * this.beatWidth);
      // how to make this a one-liner? I don't know
      while (this.scrollOffset > barX)
      {
        this.scrollOffset -= nextTileWidth;
      }
      this.notationContainer.x = -this.scrollOffset;
    }
  }
}

function loadPatternFonts() {
  if (typeof document === "undefined") return Promise.resolve();
  const id = "phaser-pattern-google-fonts";
  let stylesheetReady = Promise.resolve();
  if (!document.getElementById(id)) {
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Sono:wght@300..700&family=VT323&display=swap";
    stylesheetReady = new Promise((resolve) => {
      link.onload = resolve;
      link.onerror = resolve; // Keep the monospace fallback usable offline.
      document.head.appendChild(link);
    });
  }
  return stylesheetReady.then(() => {
    if (!document.fonts?.load) return undefined;
    return Promise.all([
      document.fonts.load('35px "Share Tech Mono"'),
      document.fonts.load('35px "Sono"'),
      document.fonts.load('35px "VT323"'),
    ]).then(() => undefined);
  });
}

function DynamicCanvas({
  width,
  height,
  mountRef
})
{
  return <div style={{ width: "100%", height: "100%", minWidth: 0, minHeight: 0, overflow: "hidden", position: "relative" }}>
    <div ref={mountRef} style={{ width: width, height: height, overflow: "hidden" }} />
  </div>
};

const CachedCanvas = React.memo(DynamicCanvas);

function PhaserPattern({
  instruments,
  tracks,
  config,
  width,
  height,
  patternTime,
  patternLength,
  tempo,
  barPosition = 1 / 3,
  scrollSpeed = 42
}) {
  console.log({inputPatternTime: patternTime, inputTempo: tempo})
  const mountRef = React.useRef(null);
  const sceneRef = React.useRef(null);
  const latestRef = React.useRef(null);

  const model = React.useMemo(
    () => preparePattern({ instruments, tracks, config, patternLength }),
    [instruments, tracks, config, patternLength]
  );
  const position = Math.max(0.05, Math.min(0.95, barPosition));

  // todo: this isn't quite correct
  // there's various times we'll have to resync I think?
  // also - are we playing? For example?
  const lastUpdateTime = React.useMemo(
    ()=>{
      return Date.now();
    },
    [patternTime]
  );

  latestRef.current = { model, position, scrollSpeed, patternTime, tempo, lastUpdateTime };

  React.useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !(width > 0) || !(height > 0)) return undefined;

    let cancelled = false;
    let game = null;

    loadPatternFonts().then(() => {
      if (cancelled || !mountRef.current) return;

      const portrait = height > width;
      class ActivePatternScene extends PatternScene {
        create() {
          this.portrait = portrait;
          this.screenWidth = width;
          this.logicalWidth = portrait ? height : width;
          this.logicalHeight = portrait ? width : height;
          this.barPosition = latestRef.current.position;
          this.scrollSpeed = latestRef.current.scrollSpeed;
          this.tempo = latestRef.current.tempo;
          this.patternTime = latestRef.current.patternTime;
          this.lastUpdateTime = latestRef.current.lastUpdateTime;
          super.create();
          this.setModel(latestRef.current.model);
          sceneRef.current = this;
        }
      }

      game = new Phaser.Game({
        type: Phaser.CANVAS,
        parent: mount,
        width,
        height,
        backgroundColor: BACKGROUND_COLOR,
        antialias: true,
        audio: { noAudio: true },
        render: { transparent: false, pixelArt: false },
        scale: { mode: Phaser.Scale.FIT, width, height },
        scene: ActivePatternScene
      });
    });

    return () => {
      cancelled = true;
      sceneRef.current = null;
      if (game) game.destroy(true);
    };
  }, [width, height]);

  React.useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.barPosition = position;
    scene.scrollSpeed = scrollSpeed;
    scene.patternTime = patternTime;
    scene.tempo = tempo;
    scene.lastUpdateTime = lastUpdateTime;
    scene.setModel(model);
  }, [model, patternTime, tempo]);

  return <CachedCanvas
    width={width}
    height={height}
    mountRef={mountRef}
  />;
}

const StyledActivePattern = React.memo(PhaserPattern);

const ComponentWithFixedSize = (props) => {
  const target = React.useRef(null);
  const [width, height] = useSize(target);
  return (
    <div ref={target} style={{ width: "100%", height: "100%" }}>
      {width > 0 && height > 0 && (
        <StyledActivePattern width={width} height={height} {...props} />
      )}
    </div>
  );
};

export default ComponentWithFixedSize;
