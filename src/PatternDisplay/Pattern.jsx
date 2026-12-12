import React from 'react';
import Part from "./Part";
import PartWithTitle from "./PartWithTitle";
import { withStyles } from '@mui/styles';
import notation from "../data/notation"
import useSize from '@react-hook/size'

const useStyles = theme => ({
  root: {
    fontFamily: "Roboto Mono",
    textAlign: "left",
    whiteSpace:"pre",
    margin: "auto",
    paddingLeft: 10,
    paddingRight: 10,
    "& .activeNote": {
      color: theme.palette.secondary.main
    }
  },
});

const makeCompactConfig = (config, index) => {
  if(index === 0 ){
    return {
      ...config
    };
  }
  else {
    return {
      ...config,
      showBeatNumbers : false
    };
  }
};

const now = ()=>{
  let date = new Date();
  return ((date.getHours() < 10)?"0":"") + date.getHours() +":"+ ((date.getMinutes() < 10)?"0":"") + date.getMinutes() +":"+ ((date.getSeconds() < 10)?"0":"") + date.getSeconds();
};

const Pattern = React.memo((props) =>
{
  if(window.trace)
  {
    window.trace(now() + " rendering pattern");
  }

  const {
    instrumentIndices,
    instrumentShouldBeHidden,
    tracksForResolution,
    resolutionForInstruments,
  } = React.useMemo(() => {

    const instrumentIndices = [...props.instruments.keys()];

    const shortNameLengths = props.instruments.map(
      inst => inst[2].shortName.length
    );

    const maxShortNameLength = Math.max(...shortNameLengths);

    const formatShortTitle = (s) => {
      return s + ' '.repeat(maxShortNameLength - s.length);
    };

    // Determine which instruments should be hidden.
    let instrumentShouldBeHidden = props.config.hideMutedParts
      ? props.instruments.map(inst => inst[3].muted)
      : Array(props.instruments.length).fill(false);

    if(props.config.hideEmptyParts)
    {
      for(const instIndex of Object.keys(props.instruments))
      {
        const inst = props.instruments[instIndex];
        const instrumentIDs = Object.keys(inst[1]);

        let partIsEmpty = true;

        for(const instID of instrumentIDs)
        {
          if(!props.tracks[instID].empty())
          {
            partIsEmpty = false;
            break;
          }
        }

        instrumentShouldBeHidden[instIndex] |= partIsEmpty;
      }
    }

    const tracksAreDense = Object.values(props.tracks)[0].isDense();

    let tracksForResolution = new Map();
    let resolutionForInstruments = [];

    for(const instIndex of Object.keys(props.instruments))
    {
      if(instrumentShouldBeHidden[instIndex])
      {
        // Skip work, insert dummy number that shouldn't be used.
        resolutionForInstruments.push(1);
      }
      else
      {
        const resolutionForInstrument = props.config.useIndividualResolution
          ? props.config.individualResolutions[instIndex].resolution
          : props.config.primaryResolution;

        resolutionForInstruments.push(resolutionForInstrument);
      }
    }

    if(tracksAreDense)
    {
      const toResolution = (track, resolutionS) => {
        if(!resolutionS) return track;

        const resolution = parseInt(resolutionS);

        if(track.resolution === resolution)
          return track;

        const compatible = track.compatible(resolution);

        return compatible ? track.format(resolution) : track;
      };

      for(const instIndex of Object.keys(props.instruments))
      {
        if(instrumentShouldBeHidden[instIndex])
        {
          // Skip work, because the instrument won't get shown.
          continue;
        }

        const inst = props.instruments[instIndex];
        const instrumentIDs = Object.keys(inst[1]);
        const resolutionForInstrument =
          resolutionForInstruments[instIndex];

        let instrumentIsCompatible = true;

        for(const instID of instrumentIDs)
        {
          instrumentIsCompatible &=
            props.tracks[instID].compatible(resolutionForInstrument);
        }

        for(const instID of instrumentIDs)
        {
          tracksForResolution[instID] = instrumentIsCompatible
            ? toResolution(
                props.tracks[instID],
                resolutionForInstrument
              )
            : props.tracks[instID];
        }
      }
    }
    else
    {
      tracksForResolution = props.tracks;
    }

    /*
     * Validate the render setup once for the whole Pattern.
     *
     * This is inside the memo because validation depends only on
     * these immutable inputs. A re-render caused by something else
     * won't cause validation to run again.
     */
    const tracks = Object.values(tracksForResolution);

    if(tracks.length !== 0)
    {
      for(const instrumentIndex of instrumentIndices)
      {
        notation.validateRenderSetup(
          props.instruments[instrumentIndex][1],
          tracks,
          resolutionForInstruments[instrumentIndex],
          props.config
        );
      }
    }

    return {
      instrumentIndices,
      instrumentShouldBeHidden,
      tracksForResolution,
      resolutionForInstruments,
    };

  }, [
    props.instruments,
    props.tracks,
    props.config,
  ]);

  const shortNameLengths = props.instruments.map(
    inst => inst[2].shortName.length
  );

  const maxShortNameLength = Math.max(...shortNameLengths);

  const formatShortTitle = (s) => {
    return s + ' '.repeat(maxShortNameLength - s.length);
  };

  // todo: to support triplet whatnot, this stuff has to change
  // we can't convert a track to a resolution in order to render it
  // ... it has to be a facet of rendering it, inside the notation
  // that ... or ... the part just has to accept a string to render and not worry about most of the stuff

  if(props.config.compactDisplay)
  {
    return (
      <div style={{"margin": "auto"}}>
        {
          instrumentIndices
            .filter(ix => !instrumentShouldBeHidden[ix])
            .map(
              (instrumentIndex) => (
                <Part
                  key={"part-" + instrumentIndex.toString()}
                  instrument={
                    props.instruments[instrumentIndex][1]
                  }
                  tracks={tracksForResolution}
                  resolution={
                    resolutionForInstruments[instrumentIndex]
                  }
                  config={
                    makeCompactConfig(
                      props.config,
                      instrumentIndex
                    )
                  }
                  modifyPatternLocation={
                    props.modifyPatternLocation
                  }
                  prefix={
                    formatShortTitle(
                      props.instruments[instrumentIndex][2].shortName
                    )
                  }
                />
              )
            )
        }
      </div>
    );
  }
  else
  {
    return (
      <div style={{"margin": "auto"}}>
        {
          instrumentIndices
            .filter(ix => !instrumentShouldBeHidden[ix])
            .map(
              (instrumentIndex) => (
                <PartWithTitle
                  key={"part-" + instrumentIndex.toString()}
                  instrumentName={
                    props.instruments[instrumentIndex][0]
                  }
                  instrument={
                    props.instruments[instrumentIndex][1]
                  }
                  tracks={tracksForResolution}
                  resolution={
                    resolutionForInstruments[instrumentIndex]
                  }
                  config={props.config}
                  modifyPatternLocation={
                    props.modifyPatternLocation
                  }
                  dense
                />
              )
            )
        }
      </div>
    );
  }
});

class ActivePattern extends React.Component
{
  constructor(props)
  {
    super(props);
    this.ref = React.createRef();
  }

  calculateBeat(config, patternTime)
  {
    const prevBeat = (patternTime !== undefined && patternTime !== null)
      ? Math.floor(patternTime / config.beatResolution)
      : null;
    return prevBeat;
  }

  changePatternTime(prevBeat, beat, force)
  {
    if((beat !== prevBeat) || force)
    {
      if(prevBeat !== null)
      {
        const prevElements = this.ref.current.getElementsByClassName("partNote" + prevBeat.toString());
        for( const e of prevElements )
        {
          e.classList.remove("activeNote");
        }
      }
      if(beat !== null)
      {
        const elements = this.ref.current.getElementsByClassName("partNote" + beat.toString());
        for( const e of elements )
        {
          e.classList.add("activeNote");
        }
      }
    }
  }

  componentDidUpdate(prevProps, prevState, snapshot)
  {
    if(window.trace)
    {
      window.trace(now() + " componentDidUpdate");
    }
    if(prevProps.instruments !== this.props.instruments
      || prevProps.tracks !== this.props.tracks
      || prevProps.config !== this.props.config
      || prevProps.classes !== this.props.classes)
    {
      if(window.trace)
      {
        window.trace(now() + " componentDidUpdate changesPatternTime");
        window.trace("changing patternTime from " + prevProps.patternTime + " to " + this.props.patternTime);
      }
      this.changePatternTime(
        // I don't quite understand why this removal is necessary
        // it seems that react smartly preserves the previous element,
        // so we need to fix its smarts or we change beatResolution partNoteX "stays highlighted"
        this.calculateBeat( prevProps.config, prevProps.patternTime),
        this.calculateBeat( this.props.config, this.props.patternTime),
        true
      );
      return true;
    }
  }

  shouldComponentUpdate(nextProps, nextState)
  {
    if(window.trace)
    {
      window.trace(now() + " componentShouldUpdate");
    }
    // we don't trigger a react-rerender on patternTime changes
    // we handle that in-browser for performance reasons
    if(nextProps.instruments !== this.props.instruments
      || nextProps.tracks !== this.props.tracks
      || nextProps.config !== this.props.config
      || nextProps.classes !== this.props.classes
      || nextProps.modifyPatternLocation !== this.props.modifyPatternLocation
      // not sure, if viewportSize **really** belongs here
      || nextProps.viewportSize !== this.props.viewportSize
    )
    {
      if(window.trace)
      {
        window.trace(now() + " componentShouldUpdate returns true");
      }
      return true;
    }
    else if( nextProps.patternTime !== this.props.patternTime)
    {
      if(window.trace)
      {
        window.trace(now() + " componentShouldUpdate changesPatternTime");
        window.trace("changing patternTime from " + this.props.patternTime + " to " + nextProps.patternTime);
      }
      this.changePatternTime(
        this.calculateBeat( this.props.config, this.props.patternTime),
        this.calculateBeat( nextProps.config, nextProps.patternTime),
        true
      );
      if(window.trace)
      {
        window.trace(now() + " componentShouldUpdate returns false");
      }
      return false;
    }
    else
    {
      if(window.trace)
      {
        window.trace(now() + " componentShouldUpdate returns false");
      }
      return false;
    }
  }

  render()
  {
    return (
      <div className={this.props.classes.root} ref={this.ref} 
        style={{width:this.props.viewportSize.width, height: this.props.viewportSize.height}}
      >
        <Pattern
          instruments={this.props.instruments}
          tracks={this.props.tracks}
          config={this.props.config}
          modifyPatternLocation={this.props.modifyPatternLocation}
          viewportSize={this.props.viewportSize}
          patternTime={this.props.patternTime}
        />
      </div>
    );
  }
}

const StyledActivePattern = withStyles(useStyles)(ActivePattern);

const ComponentWithFixedSize = (props) => {
  const target = React.useRef(null)
  const [width, height] = useSize(target);
  const viewportSize = {width, height};
  console.log("weird")
  console.log({vs: viewportSize})
  console.log("thing")
  return <StyledActivePattern
    ref={target}
    viewportSize={viewportSize}
    {...props}
    style={{width: "100%", height: "100%"}}
  />;
};

export default ComponentWithFixedSize;
