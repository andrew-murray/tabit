import React from 'react';

const getOrientation = () =>
  window.screen.height >= window.screen.width ? "portrait" : "landscape";

const useOrientation = () => {
  const [orientation, setOrientation] =
    React.useState(getOrientation())
  const updateOrientation = event => {
    setOrientation(
      getOrientation()
    )
  };

  React.useEffect(() => {
    window.addEventListener(
      'resize',
      updateOrientation
    )
    return () => {
      window.removeEventListener(
        'resize',
        updateOrientation
      )
    }
  }, []);
  return orientation;
}

export default useOrientation;