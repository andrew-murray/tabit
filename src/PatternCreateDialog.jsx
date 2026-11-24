import PropTypes from 'prop-types';
import React from 'react';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import FormControlLabel from '@mui/material/FormControlLabel';
import CustomTransferList from "./CustomTransferList";
import Select from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import Divider from '@mui/material/Divider'
import FileImport from "./FileImport";
import {makeFileParsePromise} from "./FileHandling"
import CircularProgress from '@mui/material/CircularProgress';
import Paper from "@mui/material/Paper";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Checkbox from "@mui/material/Checkbox";
import WarningIcon from '@mui/icons-material/Warning';
import Tooltip from './common/TabitTooltip';

function SelectPatternList(props)
{
  const items = props.items;
  return <Paper sx={{
    width: "200px",
    height: "230px",
    overflow: "auto"
  }}>
    <List dense component="div" role="list">
      {items.map((item) => {
        const labelId = `transfer-list-item-${item.value}-label`;

        return (
          <ListItem
            key={item.value}
            role="listitem"
            button
            onClick={()=>{props.handleChecked(item.value)}}
          >
            <ListItemIcon>
            <Checkbox
              checked={item.checked}
              tabIndex={-1}
              disableRipple
              inputProps={{ "aria-labelledby": labelId }}
            />
            </ListItemIcon>
            <ListItemText id={labelId} primary={item.label} />
            {item.warning && <WarningIcon />}
          </ListItem>
        );
      })}
      <ListItem />
    </List>
  </Paper>
}

function SongsAreCompatible(songData, otherSongData)
{
  // TODO: Check instruments will be compatible
  return true;
}

function PatternCreateDialog(props)
{

  const patternChoices = [...props.patterns.keys()].map(
    index => { return {value: index, label: props.patterns[index]}; }
  );

  let [patternNameCreate, setPatternNameCreate] = React.useState(null);
  let [patternNameCombine, setPatternNameCombine] = React.useState(null);
  let [patternRecipe, setPatternRecipe] = React.useState([]);
  let [patternReorderRemaining, setPatternReorderRemaining] = React.useState( patternChoices );
  let [patternReorder, setPatternReorder] = React.useState([]);
  let [createExpanded, setCreateExpanded] = React.useState(true);
  let [combineExpanded, setCombineExpanded] = React.useState(false);
  let [importExpanded, setImportExpanded] = React.useState(false);
  let [rearrangeExpanded, setRearrangeExpanded] = React.useState(false);
  let [combineSynchronous, setCombineSynchronous] = React.useState(false);
  let [patternTransition, setPatternTransition] = React.useState(null);
  let [importSongData, setImportSongData] = React.useState(null);
  let [selectedImports, setSelectedImports] = React.useState([]);
  let [importProcessing, setImportProcessing] = React.useState(false);

  const resetState = () => {
    setPatternNameCombine(null);
    setPatternNameCreate(null);
    setPatternRecipe([]);
    setPatternReorder([]);
    setPatternTransition(null);
    setImportProcessing(false);
    setImportSongData(null);
    setSelectedImports([]);

    // we could change these to a default, but this and combineSynchronous
    // are more helpful as persistent modes.
    // setCreateExpanded(true);
    // setCombineExpanded(false);
    // setRearrangeExpanded(false);
    // setCombineSynchronous(false);
  };

  const closeAndCommit = (commit)=>{
    if(!commit)
    {
      // we're cancelling
      resetState();
      props.onClose();
      return;
    }
    if(createExpanded)
    {
      props.onChange({name: patternNameCreate})
      resetState();
    }
    else if(combineExpanded)
    {
      // validate all fields and generate errors
      if(patternRecipe && patternNameCombine)
      {
        props.onChange({
          name: patternNameCombine,
          recipe: patternRecipe,
          synchronous: combineSynchronous,
          transition: patternTransition
        });
        resetState();
      }
    }
    else if(importExpanded)
    {
      const patterns = selectedImports
        .filter(p => p.checked)
        .map(p => importSongData.patterns[p.value]);
      if (patterns.length > 0)
      {
        props.onChange({
          patterns
        })
      }
      resetState();
    }
    else
    {
      console.error("unreachable code in closeAndCommit");
    }
    props.onClose();
  };

  const patternNameIsValid = (name) => name && props.patterns.indexOf(name) === -1;

  const createExpandedToggle = (event, enabled) =>
  {
    setCombineExpanded(!enabled);
    setCreateExpanded(enabled);
    setImportExpanded(!enabled);
    setRearrangeExpanded(!enabled);
  };
  const importExpandedToggle = (event, enabled) =>
  {
    setCombineExpanded(!enabled);
    setCreateExpanded(!enabled);
    setImportExpanded(enabled);
    setRearrangeExpanded(!enabled);
  };
  const combineExpandedToggle = (event, enabled) =>
  {
    setCombineExpanded(enabled);
    setCreateExpanded(!enabled);
    setImportExpanded(!enabled);
    setRearrangeExpanded(!enabled);
  };
  const rearrangeExpandedToggle = (event, enabled) =>
  {
    setCombineExpanded(!enabled);
    setCreateExpanded(!enabled);
    setImportExpanded(!enabled);
    setRearrangeExpanded(enabled);
  };

  const combineOptionsCommitable = patternRecipe.length >= 1 && patternNameIsValid(patternNameCombine);
  const createOptionsCommitable = patternNameIsValid(patternNameCreate);
  const canCommit = (
    ( combineExpanded && combineOptionsCommitable)
    || (createExpanded && createOptionsCommitable)
    || (importExpanded && !selectedImports.filter(p => p.checked).length !== 0)
  );

  const handleEnter = (e) =>
  {
    if(e.keyCode === 13 && canCommit)
    {
      e.preventDefault();
      closeAndCommit(true);
    }
  };   
  
  const handleFileImport = (e) =>
  {
    setImportProcessing(true);
    let parseFile = makeFileParsePromise(e.file.name, e.content)
      .then(songData => {
        if (!SongsAreCompatible(props.songData, songData))
        {
          // TODO:
          throw Error("Cannot import this song");
        }
        setImportSongData(songData);
        const selectedInitial = [...songData.patterns.keys()].map(
          index => {
            const label = songData.patterns[index].name;
            console.log({label})
            return {
              value: index,
              label,
              checked: !props.patterns.includes(label),
              warning: props.patterns.includes(label)
            };
          }
        );
        setSelectedImports(selectedInitial);
        setImportProcessing(false);
      })
      .catch(err => {
        console.error("lazy error handling in file import - add pattern");
        console.log({err});
        setImportProcessing(false);
      });
  };

  const consecutiveString = "Consecutive";
  const synchronousString = "Synchronous";
  const handleCombineSyncChange = (e) =>
  {
    const sync = e.target.value === synchronousString;
    setCombineSynchronous(sync);
  };
  return <Dialog
    open={props.open}
    onClose={props.onClose}
    aria-labelledby="pattern-edit-dialog"
    aria-describedby="pattern-edit-dialog"
  >
    <DialogContent
    >
      <Accordion expanded={createExpanded} onChange={createExpandedToggle}>
      <AccordionSummary
        aria-controls="option-create"
        id="panel-create"
        expandIcon={<ExpandMoreIcon />}
      >
        <Typography>Create new pattern</Typography>
      </AccordionSummary>
      <AccordionDetails>
      <Box style={{display: "flex", flexDirection: "column"}}>
        <TextField
          error={patternNameCreate && !patternNameIsValid(patternNameCreate)}
          label="Pattern Name"
          helperText={patternNameCreate && !patternNameIsValid(patternNameCreate) ? "Pattern names must be unique." : undefined}
          variant="outlined"
          onChange={(event)=>{setPatternNameCreate(event.target.value);}}
          style={{alignSelf: "flex-end"}}
          onKeyDown={handleEnter}
        />
      </Box>
      </AccordionDetails>
      </Accordion>
      <Accordion expanded={combineExpanded} onChange={combineExpandedToggle}>
      <AccordionSummary
        aria-controls="option-combine"
        id="panel-combine"
        expandIcon={<ExpandMoreIcon />}
      >
        <Typography>Combine Patterns</Typography>
      </AccordionSummary>
      <AccordionDetails style={{display: "flex", flexDirection: "column"}}>
        <CustomTransferList
          items={patternChoices}
          selectedItems={patternRecipe}
          onChange={setPatternRecipe}
        />
        <Box style={{display: "flex", flexDirection: "column", alignContent: "flex-end"}}>
          <Typography
            style={{ display:"inline"}}
          >
            Transitions to:
          </Typography>
          <Select
            labelId="pattern-transition-select"
            id="pattern-transition-select"
            label="Transitions to:"
            value={patternTransition ?? ""}
            // style={{alignSelf: "flex-end"}}
            onChange={(event) => {
              setPatternTransition(event.target.value === "" ? null : event.target.value);
            }}
          >
            <MenuItem
              key={"null-transition-select"}
              value={""}
              style={{minHeight: "1.5rem"}}
            />
            <Divider />
            {patternChoices.map(item => <MenuItem
                key={"transition-select-" + item.value.toString()}
                value={item.value}
            >
              {item.label}
            </MenuItem>
            )}
          </Select>
        </Box>
        <Box style={{display: "flex", flexDirection: "row"}}>
          <Box style={{flexGrow: 1}} />
          <Box style={{display: "flex", flexDirection: "column", justifyContent: "center"}}>
            <RadioGroup
              aria-labelledby="radio-combine-mode"
              name="radio-combine-mode"
              value={combineSynchronous ? synchronousString : consecutiveString}
              onChange={handleCombineSyncChange}
            >
              <FormControlLabel value={synchronousString} control={<Radio />} label={synchronousString} />
              <FormControlLabel value={consecutiveString} control={<Radio />} label={consecutiveString} />
            </RadioGroup>
          </Box>
          <Box style={{display: "flex", flexDirection: "column", justifyContent: "center"}}>
            <TextField
              error={patternNameCombine && !patternNameIsValid(patternNameCombine)}
              label="Pattern Name"
              helperText={patternNameCombine && !patternNameIsValid(patternNameCombine) ? "Pattern names must be unique." : undefined}
              variant="outlined"
              onChange={(event)=>{setPatternNameCombine(event.target.value);}}
              style={{alignSelf: "flex-end"}}
              onKeyDown={handleEnter}
            />
          </Box>
        </Box>
      </AccordionDetails>
      </Accordion>
      <Accordion expanded={importExpanded} onChange={importExpandedToggle}>
      <AccordionSummary
        aria-controls="option-import"
        id="panel-import"
        expandIcon={<ExpandMoreIcon />}
      >
        <Typography>Import patterns</Typography>
      </AccordionSummary>
      <AccordionDetails>
      <Box style={{display: "flex", flexDirection: "column", alignItems: "center"}}>
        {
          (importSongData !== null) && <SelectPatternList
            items={selectedImports}
            handleChecked={(selectedIndex) => {
              setSelectedImports(
                selectedImports.map(p => {
                  if (p.value !== selectedIndex)
                  {
                    return p;
                  }
                  else
                  {
                    return {
                      value: p.value,
                      label: p.label,
                      checked: !p.checked
                    };
                  }
                })
              )
            }}
          />
        }
        {
          (importSongData !== null) &&
            <Typography style={{margin: 1, padding: 1}}>
                Items marked with <span style={{verticalAlign: "bottom"}}><WarningIcon size="small" style={{position: "relative", bottom: 0}} /></span> will override existing patterns.
            </Typography>
        }
        {
          (importSongData === null) && (
            importProcessing ? <div style={{margin: "1em"}}><CircularProgress color="secondary"/></div>
            : <Box style={{display: "flex", flexDirection: "column", alignItems: "center"}}>
              <FileImport
                style={{margin: "1em"}}
                variant="contained"
                onImport={handleFileImport}
                accept=".tabit,.h2song"
                color="secondary"
              />
              </Box>
          )
        }
      </Box>
      </AccordionDetails>
      </Accordion>
      { false && <Accordion expanded={rearrangeExpanded} onChange={rearrangeExpandedToggle}>
      <AccordionSummary
        aria-controls="option-rearrange"
        id="panel-rearrange"
        expandIcon={<ExpandMoreIcon />}
      >
        <Typography>Rearrange Patterns</Typography>
      </AccordionSummary>
      <AccordionDetails style={{display: "flex", flexDirection: "column"}}>
        <CustomTransferList
          items={patternReorderRemaining}
          selectedItems={patternReorder}
          onChange={(e)=>{
            const valuesInSelected = e.map(e=>e.value);
            const remaining = patternChoices.filter(p=>!valuesInSelected.includes(p.value));
            // todo: doing this is broken
            // either the things must be controlled/uncontrolled
            setPatternReorderRemaining(remaining);
            setPatternReorder(e);
          }}
        />
      </AccordionDetails>
      </Accordion>
    }
    </DialogContent>
    <DialogActions>
      <Button onClick={()=>{closeAndCommit(true)}} disabled={!canCommit}>
        Confirm
      </Button>
      <Button onClick={()=>{closeAndCommit(false)}} disabled={false}>
        Close
      </Button>
    </DialogActions>
  </Dialog>
}

PatternCreateDialog.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  patterns: PropTypes.array.isRequired,
  onChange: PropTypes.func.isRequired
}

export default PatternCreateDialog;
