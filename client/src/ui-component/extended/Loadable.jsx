// Ruta lazy con indicador de carga (FRONTEND_STANDARD, "Rutas y menú").
import { Suspense } from 'react';
import Loader from './Loader';

const Loadable = (Component) =>
  function LoadableComponent(props) {
    return (
      <Suspense fallback={<Loader />}>
        <Component {...props} />
      </Suspense>
    );
  };

export default Loadable;
