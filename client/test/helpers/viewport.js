// Ancho de pantalla para useMediaQuery: jsdom no calcula media queries. `setViewport(390)` es el teléfono;
// se llama antes de renderizar. test/setup.js deja el valor inicial (ninguna consulta coincide).
const minMax = (query) => ({
  min: Number(/min-width:\s*([\d.]+)px/.exec(query)?.[1] ?? 0),
  max: Number(/max-width:\s*([\d.]+)px/.exec(query)?.[1] ?? Infinity)
});

export const setViewport = (width) => {
  window.matchMedia = (query) => {
    const { min, max } = minMax(query);
    return {
      matches: /width/.test(query) && width >= min && width <= max,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    };
  };
};
