
import React from "react";
import Phaser from "phaser";
import notation from "../data/notation";
import SparseTrack from "../data/SparseTrack";
import useSize from '@react-hook/size'
import { useTheme } from '@mui/styles';
import useOrientation from "../common/orientation";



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

function preparePattern(props) {
  const { instruments, tracks, config } = props;

  assertSupported(instruments, tracks, config);

  const resolvedConfig = overrideConfigForRender(config);
  const instrumentIndices = instruments.map((_, index) => index);

  const hidden = instruments.map((instrument) => {
    const muted = resolvedConfig.hideMutedParts && instrument[3]?.muted;

    const empty =
      resolvedConfig.hideEmptyParts &&
      Object.keys(instrument[1]).every(
        (trackID) => tracks[trackID].empty()
      );

    return Boolean(muted || empty);
  });

  const visibleInstruments = instrumentIndices.filter(
    (index) => !hidden[index]
  );

  if (visibleInstruments.length === 0) {
    return { rows: [] };
  }

  const resolutions = instruments.map((_, index) => {
    if (hidden[index]) return 1;

    return resolvedConfig.useIndividualResolution
      ? resolvedConfig.individualResolutions[index].resolution
      : resolvedConfig.primaryResolution;
  });

  const allTracks = Object.values(tracks);

  for (const index of visibleInstruments) {
    notation.validateRenderSetup(
      instruments[index][1],
      allTracks,
      resolutions[index],
      resolvedConfig
    );

    if (!(resolutions[index] > 0)) {
      throw new Error("Instrument resolution must be greater than zero");
    }
  }

  const rows = [];

  const shortNameLengths = instruments.map(
    (instrument) => instrument[2]?.shortName?.length ?? 0
  );

  const maxShortNameLength = Math.max(0, ...shortNameLengths);

  const formatShortTitle = (name) =>
    name + " ".repeat(maxShortNameLength - name.length);

  const includeShortName = false;
  
  if (resolvedConfig.compactDisplay) {
    visibleInstruments.forEach((index, visibleIndex) => {
      const instrument = instruments[index];
      const shortName = includeShortName ? formatShortTitle(
        instrument[2]?.shortName ?? ""
      ) : "";

      const instrumentConfig = {
        ...resolvedConfig,
        ...(visibleIndex > 0 ? { showBeatNumbers: false } : {})
      };

      rows.push(
        ...formatInstrumentLines(
          instrument[1],
          tracks,
          resolutions[index],
          instrumentConfig,
          shortName
        )
      );
    });
  } else {
    visibleInstruments.forEach((index) => {
      const instrument = instruments[index];

      appendTitleRow(rows, instrument[0]);

      rows.push(
        ...formatInstrumentLines(
          instrument[1],
          tracks,
          resolutions[index],
          resolvedConfig,
          ""
        )
      );
    });
  }

  return { rows, visibleInstruments };
}

function appendTitleRow(rows, title) {
  rows.push([{ text: String(title), underline: false, title: true }]);
}

function PhaserPattern({ instruments, tracks, config, viewportSize }) {

  const orientation = useOrientation();
  const FONT_SIZE = 35;
  const CHAR_WIDTH = 12.1;
  const LINE_HEIGHT = 40;
  const PADDING = 10;

  const mountRef = React.useRef(null);
  if (!(viewportSize !== undefined && viewportSize.width >= 0 && viewportSize.height >= 0)) return undefined;
  const theme = useTheme();
  React.useEffect(() => {
    if (!mountRef.current) return undefined;  

    const model = preparePattern({ instruments, tracks, config });
    const instrumentNames = model.visibleInstruments.map(k => instruments[k].shortName);
    const maxChars = Math.max(
      1,
      ...model.rows.map((row) =>
        row.reduce((sum, segment) => sum + segment.text.length, 0)
      )
    );

    const width = viewportSize.width;
    const height = viewportSize.height;
    class PatternScene extends Phaser.Scene {
      create() {
        this.cameras.main.setBackgroundColor("#775577");

        model.rows.forEach((segments, rowIndex) => {
          let x = PADDING;
          const y = PADDING + rowIndex * LINE_HEIGHT;

          segments.forEach((segment) => {
            const style = {
              fontFamily: "monospace",
              fontSize: `${FONT_SIZE}px`,
              color: theme.palette.text.primary, // "#222222",
              padding: { x: 0, y: 0 }
            };

            if (segment.underline) {
              style.underline = {
                color: "#222222",
                thickness: 1
              };
            }

            const text = this.add.text(x, y, segment.text, style);

            // Phaser's monospace font metrics determine the next position.
            x += text.width;
          });
        });
      }
    }

    const game = new Phaser.Game({
      type: Phaser.CANVAS,
      parent: mountRef.current,
      width,
      height,
      // backgroundColor: "#775577",
      antialias: false, // true,
      audio: { noAudio: true },
      render: {
        transparent: false,
        pixelArt: false
      },
      scale: {
        mode: Phaser.Scale.NONE,
        width,
        height
      },
      scene: PatternScene
    });

    return () => {
      game.destroy(true);
    };
  }, [instruments, tracks, config]);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        overflow: "auto",
        margin: "auto",
        textAlign: "left"
      }}
    >
      <div
        ref={mountRef}
        style={{
          width: "max-content",
          minWidth: "100%"
        }}
      />
    </div>
  );
}



const StyledActivePattern = React.memo(PhaserPattern);

const ComponentWithFixedSize = (props) => {
  const target = React.useRef(null)
  const [width, height] = useSize(target);
  const viewportSize = {width, height};
  return <div ref={target} style={{width: "100%", height: "100%"}} id="happy">
    {width > 0 && height > 0 &&
      <StyledActivePattern
        viewportSize={viewportSize}
        {...props}
      />
    }
  </div>;
};

export default ComponentWithFixedSize;