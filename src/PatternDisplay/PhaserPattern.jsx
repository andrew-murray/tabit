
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

function preparePattern({ instruments, tracks, config }) {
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

  return { lanes };
}

const FONT_SIZE = 35;
const LINE_HEIGHT = 40;
const LANE_GAP = 16;
const TILE_GAP = 36;
const TEXT_COLOR = "#eeeeee";
const BACKGROUND_COLOR = "#171717";

class PatternScene extends Phaser.Scene {
  constructor() {
    super({ key: "PatternScene" });
    this.scrollOffset = 0;
    this.tileWidth = 1;
    this.scrollSpeed = 42;
    this.model = { lanes: [] };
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

    this.sceneReady = true;
    this.drawModel(this.model);
    if (this.onReady) this.onReady(this);
  }

  setModel(model) {
    this.model = model;
    if (this.sceneReady) this.drawModel(model);
  }

  drawModel(model) {
    this.notationContainer.removeAll(true);
    this.overlayContainer.removeAll(true);

    const width = this.logicalWidth;
    const height = this.logicalHeight;
    if (!(width > 0) || !(height > 0) || model.lanes.length === 0) {
      this.tileWidth = 1;
      this.scrollOffset = 0;
      return;
    }

    const laneHeights = model.lanes.map(
      (lane) => Math.max(1, lane.rows.length) * LINE_HEIGHT + LANE_GAP
    );
    const totalHeight = laneHeights.reduce((sum, value) => sum + value, 0);
    let laneY = Math.max(12, (height - totalHeight) / 2);

    const laneLayouts = model.lanes.map((lane, index) => {
      const layout = { lane, y: laneY, height: laneHeights[index] };
      laneY += laneHeights[index];
      return layout;
    });

    const textStyle = {
      fontFamily: "monospace",
      fontSize: `${FONT_SIZE}px`,
      color: TEXT_COLOR,
      padding: { x: 0, y: 0 }
    };

    const drawTile = (offsetX) => {
      let widest = 0;
      laneLayouts.forEach(({ lane, y }) => {
        lane.rows.forEach((segments, rowIndex) => {
          let x = offsetX;
          const rowY = y + rowIndex * LINE_HEIGHT;
          segments.forEach((segment) => {
            if (!segment.text) return;
            const style = { ...textStyle };
            if (segment.underline) {
              style.underline = { color: TEXT_COLOR, thickness: 1 };
            }
            const text = this.add.text(x, rowY, segment.text, style);
            text.setOrigin(0, 0);
            this.notationContainer.add(text);
            x += text.width;
          });
          widest = Math.max(widest, x - offsetX);
        });
      });
      return widest;
    };

    const measuredWidth = drawTile(0);
    const nextTileWidth = Math.max(1, measuredWidth + TILE_GAP);
    const copies = Math.ceil(width / nextTileWidth) + 2;
    for (let i = 1; i < copies; i++) drawTile(i * nextTileWidth);

    this.scrollOffset %= nextTileWidth;
    this.tileWidth = nextTileWidth;
    this.notationContainer.x = -this.scrollOffset;

    const barX = width * this.barPosition;
    const labelTexts = laneLayouts.map(({ lane, y, height: laneHeight }) => {
      const label = this.add.text(
        barX, y + laneHeight / 2, lane.name, textStyle
      );
      label.setOrigin(0.5, 0.5);
      this.overlayContainer.add(label);
      return label;
    });

    const labelWidth = Math.max(0, ...labelTexts.map((label) => label.width));
    const backing = this.add.rectangle(
      barX, height / 2, labelWidth + 24, height, 0x171717, 1
    );
    backing.setOrigin(0.5, 0.5);
    this.overlayContainer.addAt(backing, 0);

    const marker = this.add.graphics();
    marker.lineStyle(2, 0xffffff, 0.9);
    marker.lineBetween(barX, 0, barX, height);
    this.overlayContainer.add(marker);
    this.overlayContainer.bringToTop(marker);
    labelTexts.forEach((label) => this.overlayContainer.bringToTop(label));
  }

  update(_time, delta) {
    if (!this.notationContainer || this.tileWidth <= 0) return;
    this.scrollOffset =
      (this.scrollOffset + (this.scrollSpeed * delta) / 1000) % this.tileWidth;
    this.notationContainer.x = -this.scrollOffset;
  }
}

function PhaserPattern({
  instruments,
  tracks,
  config,
  width,
  height,
  barPosition = 1 / 3,
  scrollSpeed = 42
}) {
  const mountRef = React.useRef(null);
  const sceneRef = React.useRef(null);
  const latestRef = React.useRef(null);

  const model = React.useMemo(
    () => preparePattern({ instruments, tracks, config }),
    [instruments, tracks, config]
  );
  const position = Math.max(0.05, Math.min(0.95, barPosition));
  latestRef.current = { model, position, scrollSpeed };

  // Create the Phaser game only for a real mount/viewport-size change.
  // Data/config changes are handled by the separate scene-update effect below.
  React.useEffect(() => {
    const mount = mountRef.current;
    if (!mount || !(width > 0) || !(height > 0)) return undefined;

    const portrait = height > width;
    class ActivePatternScene extends PatternScene {
      create() {
        this.portrait = portrait;
        this.screenWidth = width;
        this.logicalWidth = portrait ? height : width;
        this.logicalHeight = portrait ? width : height;
        this.barPosition = latestRef.current.position;
        this.scrollSpeed = latestRef.current.scrollSpeed;
        super.create();
        this.setModel(latestRef.current.model);
        sceneRef.current = this;
      }
    }

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: mount,
      width,
      height,
      backgroundColor: BACKGROUND_COLOR,
      antialias: false,
      audio: { noAudio: true },
      render: { transparent: false, pixelArt: false },
      scale: { mode: Phaser.Scale.NONE, width, height },
      scene: ActivePatternScene
    });

    return () => {
      sceneRef.current = null;
      game.destroy(true);
    };
  }, [width, height]);

  // This effect runs when notation, names, configuration or controls change.
  // It updates display objects in the existing scene; it never destroys Phaser.
  React.useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.barPosition = position;
    scene.scrollSpeed = scrollSpeed;
    scene.setModel(model);
  }, [model, position, scrollSpeed]);

  return (
    <div style={{ width: "100%", height: "100%", minWidth: 0, minHeight: 0, overflow: "hidden", position: "relative" }}>
      <div ref={mountRef} style={{ width: "100%", height: "100%", overflow: "hidden" }} />
    </div>
  );
}

const StyledActivePattern = React.memo(PhaserPattern);

const ComponentWithFixedSize = (props) => {
  const target = React.useRef(null);
  const [width, height] = [1600, 600]; // useSize(target);
  return (
    <div ref={target} style={{ width: "100%", height: "100%" }}>
      {width > 0 && height > 0 && (
        <StyledActivePattern width={width} height={height} {...props} />
      )}
    </div>
  );
};

export default ComponentWithFixedSize;
