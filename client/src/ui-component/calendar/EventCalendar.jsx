// Calendario de eventos (agenda, citas, turnos, vencimientos) sobre react-big-calendar con date-fns,
// en español. Los colores salen de la paleta (`color: 'primary' | 'secondary' | 'success' |
// 'warning' | 'error' | 'info'`), nunca de un hex, y funciona en claro y oscuro (DEC-029).
// Móvil primero (DEC-040): en el teléfono abre en "Agenda" (lista), que se lee sin desplazar de lado.
// Los eventos vienen del servidor: el componente no guarda datos; avisa con `onRangeChange` qué
// rango se está viendo para que la pantalla los pida.
import PropTypes from 'prop-types';
import { useMemo, useState } from 'react';
import { Calendar, Views, dateFnsLocalizer } from 'react-big-calendar';
import { format, getDay, parse, startOfWeek } from 'date-fns';
import { es } from 'date-fns/locale';
import { Box, LinearProgress, useMediaQuery } from '@mui/material';
import 'react-big-calendar/lib/css/react-big-calendar.css';

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date) => startOfWeek(date, { weekStartsOn: 1 }),
  getDay,
  locales: { es }
});

const MESSAGES = {
  date: 'Fecha',
  time: 'Hora',
  event: 'Evento',
  allDay: 'Todo el día',
  week: 'Semana',
  work_week: 'Semana laboral',
  day: 'Día',
  month: 'Mes',
  previous: 'Anterior',
  next: 'Siguiente',
  yesterday: 'Ayer',
  tomorrow: 'Mañana',
  today: 'Hoy',
  agenda: 'Agenda',
  noEventsInRange: 'No hay eventos en este rango.',
  showMore: (count) => `+${count} más`
};

const COLORS = ['primary', 'secondary', 'success', 'warning', 'error', 'info'];
const VIEWS = [Views.MONTH, Views.WEEK, Views.DAY, Views.AGENDA];

// Estilos de react-big-calendar llevados a la paleta (variables CSS del tema: claro y oscuro).
const calendarSx = (theme) => {
  const { palette } = theme.vars;
  return {
    position: 'relative',
    '& .rbc-calendar': { fontFamily: theme.typography.fontFamily, color: palette.text.primary },
    '& .rbc-month-view, & .rbc-time-view, & .rbc-agenda-view, & .rbc-header, & .rbc-day-bg + .rbc-day-bg, & .rbc-month-row + .rbc-month-row, & .rbc-time-content, & .rbc-time-header-content, & .rbc-timeslot-group, & .rbc-day-slot .rbc-time-slot, & .rbc-agenda-view table.rbc-agenda-table, & .rbc-agenda-view table.rbc-agenda-table tbody > tr > td + td, & .rbc-agenda-view table.rbc-agenda-table tbody > tr + tr, & .rbc-time-header.rbc-overflowing, & .rbc-time-content > * + * > *':
      { borderColor: palette.divider },
    '& .rbc-month-view, & .rbc-time-view, & .rbc-agenda-view': { borderRadius: `${theme.shape.borderRadius}px` },
    '& .rbc-off-range-bg': { backgroundColor: palette.action.hover },
    '& .rbc-off-range': { color: palette.text.disabled },
    '& .rbc-today': { backgroundColor: `rgba(${palette.primary.mainChannel} / 0.08)` },
    '& .rbc-current-time-indicator': { backgroundColor: palette.secondary.main },
    '& .rbc-header': { py: 1, fontWeight: 600, textTransform: 'capitalize' },
    '& .rbc-toolbar': { gap: 1, flexWrap: 'wrap', mb: 2 },
    '& .rbc-toolbar .rbc-toolbar-label': { fontWeight: 700, fontSize: '1rem', textTransform: 'capitalize', order: { xs: -1, md: 0 }, flexBasis: { xs: '100%', md: 'auto' } },
    '& .rbc-toolbar button': {
      color: palette.text.primary,
      borderColor: palette.divider,
      minHeight: 36,
      fontFamily: 'inherit',
      '&:hover, &:focus': { backgroundColor: palette.action.hover },
      '&.rbc-active': { backgroundColor: palette.primary.main, color: palette.primary.contrastText, boxShadow: 'none' }
    },
    '& .rbc-event, & .rbc-day-slot .rbc-background-event': { borderRadius: '6px', border: 'none', px: 0.75, fontSize: '0.8125rem' },
    '& .rbc-show-more': { color: palette.primary.main, backgroundColor: 'transparent' },
    '& .rbc-agenda-view table.rbc-agenda-table thead > tr > th': { borderColor: palette.divider },
    // En mes, semana y día el evento va relleno del color; en la agenda (lista) solo el borde
    // izquierdo de la fila, para que el texto se lea igual en claro y oscuro.
    ...Object.fromEntries(COLORS.map((color) => [`& .rbc-event.event-${color}`, { backgroundColor: palette[color].main, color: palette[color].contrastText }])),
    ...Object.fromEntries(
      COLORS.map((color) => [`& .rbc-agenda-view tr.event-${color} > td:first-of-type`, { borderLeft: `4px solid ${palette[color].main}` }])
    ),
    '& .rbc-agenda-view tr[class*="event-"]': { backgroundColor: 'transparent !important', color: `${palette.text.primary} !important` }
  };
};

export default function EventCalendar({
  events,
  onSelectEvent,
  onSelectSlot,
  onRangeChange,
  loading = false,
  defaultView,
  defaultDate,
  height = 640
}) {
  const isPhone = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const [view, setView] = useState(defaultView ?? (isPhone ? Views.AGENDA : Views.MONTH));
  const [date, setDate] = useState(defaultDate ?? new Date());

  const eventPropGetter = useMemo(() => (event) => ({ className: `event-${COLORS.includes(event.color) ? event.color : 'primary'}` }), []);

  return (
    <Box sx={calendarSx}>
      {loading && <LinearProgress sx={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 }} aria-label="Cargando eventos" />}
      <Calendar
        localizer={localizer}
        culture="es"
        messages={MESSAGES}
        events={events}
        views={VIEWS}
        view={view}
        onView={setView}
        date={date}
        onNavigate={setDate}
        onRangeChange={onRangeChange}
        onSelectEvent={onSelectEvent}
        onSelectSlot={onSelectSlot}
        selectable={Boolean(onSelectSlot)}
        eventPropGetter={eventPropGetter}
        popup
        style={{ height: view === Views.AGENDA ? 'auto' : height, minHeight: 360 }}
      />
    </Box>
  );
}

EventCalendar.propTypes = {
  events: PropTypes.arrayOf(
    PropTypes.shape({
      id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
      title: PropTypes.string.isRequired,
      start: PropTypes.instanceOf(Date).isRequired,
      end: PropTypes.instanceOf(Date).isRequired,
      allDay: PropTypes.bool,
      color: PropTypes.oneOf(COLORS)
    })
  ).isRequired,
  onSelectEvent: PropTypes.func,
  onSelectSlot: PropTypes.func,
  onRangeChange: PropTypes.func,
  loading: PropTypes.bool,
  defaultView: PropTypes.oneOf(VIEWS),
  defaultDate: PropTypes.instanceOf(Date),
  height: PropTypes.number
};
