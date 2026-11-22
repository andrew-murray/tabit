import SongLoaders from "./SongLoaders"
import h2 from "./data/h2"

function SongNameFromFile(filename)
{
  if(filename === null || filename === undefined)
  {
    return null;
  }
  if( filename.includes(".") )
  {
    const songTitle = filename.split('.').slice(0, -1).join('.');
    return songTitle;
  }
  else
  {
    return filename;
  }
}

export function makeFileParsePromise(filename, content)
{
  if(filename.includes("h2song"))
  {
    // assume it's a() tabit file!
    return h2.parseHydrogenPromise(content, SongLoaders.TRACK_FORMAT_SPARSE)
      .then(h => {
        return SongLoaders.LoadJSON(
          h,
          SongNameFromFile(filename),
          filename,
          true // fromHydrogen
        );
      });
  }
  else
  {
    return Promise.resolve(content)
      .then((content)=>{
        // in the case of localStorage API content will be an object already
        return typeof(content) === "string" ? JSON.parse(content) : content;
      })
      .then( data => {
        return SongLoaders.LoadJSON(
          data,
          data.songName ? data.songName : SongNameFromFile(filename),
          filename,
          false // fromHydrogen
        );
      } );
  }
}

export default {makeFileParsePromise};

