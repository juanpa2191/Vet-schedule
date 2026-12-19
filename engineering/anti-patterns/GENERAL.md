# Anti-patrones generales

- **Implementar antes de analizar.** Saltarse el [protocolo](../AGENT_WORKFLOW.md) porque el pedido "parece chico".
- **Inventar una convención cuando ya existe una.** Antes de crear un helper, un componente o un formato de respuesta, buscar el que ya existe.
- **Documentar algo como existente sin verificarlo.** Evidencia típica: documentos que siguen describiendo una integración que ya se eliminó del código.
- **Copiar reglas entre documentos.** La copia se desactualiza y termina contradiciendo al original. Evidencia típica: un `CLAUDE.md` que sigue pidiendo sincronizar un archivo que ya se eliminó.
- **Usar como referencia la guía de otro proyecto.** Una guía con otro stack, SQL crudo o autor enviado por el cliente viola reglas de aquí aunque "se parezca".
- **Inventar rutas, áreas o carpetas que no existen.** `/api/masters/…`, `client/src/pages/admin/…` cuando lo registrado es `/api/admin/…` y `client/src/views/admin/…`. La lista cerrada está en `MODULE_STANDARD`, "Dónde vive un módulo".
- **Tratar un workflow como un CRUD.** Una entidad con ciclo de vida y un "PUT del estado" pierde las guardas, el historial y la idempotencia.
- **Sobrediseñar un catálogo.** Un catálogo de nivel 1 no necesita capas, repositorios ni eventos propios.
- **Refactor masivo dentro de una tarea chica.** La deriva que no es de la tarea se anota en la [deuda](../debt/TECHNICAL_DEBT.md).
- **Resolver un bug con un parche que esconde el síntoma.** Evidencia: un middleware de errores que leía solo `err.status` hacía responder 500 a casi todo error de negocio. La corrección fue leer `.statusCode` en el middleware, no poner `try/catch` en cada controller.
- **Llenar en silencio un requisito que falta.** Se pregunta.
- **Dejar código muerto "por si acaso".** Evidencia: rutas montadas que apuntaban a tablas inexistentes; una exponía datos sin sesión.
- **Una regla importante sin mecanismo.** Si romperla no hace fallar nada (una restricción, un test guardián, un middleware), tarde o temprano se rompe.
- **Reportar "terminado" sin verificar.** "Compila" no es "funciona"; "tests verdes" sin haberlos corrido es inventar.
