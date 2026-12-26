// Ficha de la mascota (ADR-0008): datos, propietario, edad calculada por el servidor y la historia
// clínica (ADR-0009) con sus registros nuevos (consulta, vacuna, desparasitación, fórmula), el carnet de
// vacunas (ADR-0011) con su descarga en PDF, las desparasitaciones (ADR-0021), las próximas citas (ADR-0013),
// la foto y los archivos de la mascota (ADR-0020). Con permiso se registra, corrige o quita el fallecimiento.
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FormProvider, useForm } from 'react-hook-form';
import { Button, Chip, Grid, Stack } from '@mui/material';
import { getPetAPI, setDeceasedPetAPI } from 'api/requests/petsApi';
import useCanDo from 'hooks/useCanDo';
import BaseDialog from 'ui-component/extended/BaseDialog';
import LabelValue from 'ui-component/display/LabelValue';
import DateField from 'ui-component/forms/DateField';
import SubCard from 'ui-component/cards/SubCard';
import ClinicalHistory from 'views/clinical/clinicalRecords/components/ClinicalHistory';
import ConsultationDialog from 'views/clinical/consultations/components/ConsultationDialog';
import WeightCurve from 'views/clinical/consultations/components/WeightCurve';
import VaccinationCard from 'views/clinical/vaccinations/components/VaccinationCard';
import VaccinationDialog from 'views/clinical/vaccinations/components/VaccinationDialog';
import VaccinationCardPdfButton from 'views/clinical/vaccinations/components/VaccinationCardPdfButton';
import ConversationLinkButton from 'views/clinical/conversations/components/ConversationLinkButton';
import DewormingCard from 'views/clinical/dewormings/components/DewormingCard';
import DewormingDialog from 'views/clinical/dewormings/components/DewormingDialog';
import PrescriptionDialog from 'views/clinical/prescriptions/components/PrescriptionDialog';
import UpcomingAppointments from 'views/clinical/appointments/components/UpcomingAppointments';
import ReminderStatusList from 'views/clinical/reminders/components/ReminderStatusList';
import AttachmentsSection from 'views/clinical/attachments/components/AttachmentsSection';
import PetPhoto from './PetPhoto';
import { fDateOnly } from 'utils/formatDate';
import { apiErrorMessage, showError, showSuccess } from 'services/ToastService';
import { ageLabel, optionLabel, REPRODUCTIVE_OPTIONS, SEX_OPTIONS } from '../petTerms';

const HALF = { xs: 12, sm: 6 };

// open(row, onChanged): `onChanged` recarga el listado después de registrar el fallecimiento.
/** Cobrar lo atendido (ADR-0017, decisión 6): abre una venta con el propietario y la mascota. */
const chargeButtons = (pet, canDo, navigate) =>
  pet && canDo('billing.sales.create') ? [{ label: 'Cobrar', onClick: () => navigate(`/billing/sales?ownId=${pet.ownId}&petId=${pet.petId}`) }] : [];

const PetDetailDialog = forwardRef(function PetDetailDialog(_props, ref) {
  const canDo = useCanDo();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pet, setPet] = useState(null);
  const [editingDeath, setEditingDeath] = useState(false);
  const onChanged = useRef(null);
  const consultationDialog = useRef(null);
  const vaccinationDialog = useRef(null);
  const dewormingDialog = useRef(null);
  const prescriptionDialog = useRef(null);
  const [historyKey, setHistoryKey] = useState(0);
  const reloadHistory = () => setHistoryKey((key) => key + 1);
  const methods = useForm({ defaultValues: { deceasedAt: null } });

  const load = async (petId, { quiet = false } = {}) => {
    if (!quiet) setLoading(true);
    try {
      const { data } = await getPetAPI(petId);
      setPet(data);
      methods.reset({ deceasedAt: data.deceasedAt });
    } catch (err) {
      showError(apiErrorMessage(err, 'No se pudo cargar la mascota.'));
      setOpen(false);
    } finally {
      setLoading(false);
    }
  };

  useImperativeHandle(ref, () => ({
    open(row, changed) {
      onChanged.current = changed ?? null;
      setPet(null);
      setEditingDeath(false);
      setOpen(true);
      load(row.petId);
    }
  }));

  const saveDeath = (deceasedAt) =>
    methods.handleSubmit(async () => {
      try {
        const { data } = await setDeceasedPetAPI(pet.petId, deceasedAt === undefined ? methods.getValues('deceasedAt') : deceasedAt);
        showSuccess(data.message);
        setEditingDeath(false);
        load(pet.petId);
        onChanged.current?.();
      } catch (err) {
        showError(apiErrorMessage(err, 'No se pudo guardar la fecha.'));
      }
    })();

  // Registros nuevos solo para una mascota activa y viva; cada uno con su permiso.
  const canRecord = pet && !pet.deceasedAt && pet.staId === 1;
  const navigate = useNavigate();
  const newRecordButtons = canRecord
    ? [
        canDo('clinical.consultations.create') && {
          label: 'Nueva consulta',
          onClick: () => consultationDialog.current.open({ mode: 'create', petId: pet.petId })
        },
        canDo('clinical.vaccinations.create') && {
          label: 'Registrar vacuna',
          onClick: () => vaccinationDialog.current.open({ mode: 'create', petId: pet.petId, speciesId: pet.speId })
        },
        canDo('clinical.dewormings.create') && {
          label: 'Registrar desparasitación',
          onClick: () => dewormingDialog.current.open({ mode: 'create', petId: pet.petId })
        },
        canDo('clinical.prescriptions.create') && {
          label: 'Nueva fórmula',
          onClick: () => prescriptionDialog.current.open({ mode: 'create', petId: pet.petId })
        }
      ].filter(Boolean)
    : [];
  newRecordButtons.push(...chargeButtons(pet, canDo, navigate));

  let birth = null;
  if (pet?.birthDate) birth = pet.birthDateEstimated ? `${fDateOnly(pet.birthDate)} (aproximada)` : fDateOnly(pet.birthDate);

  return (
    <BaseDialog
      open={open}
      title={pet ? `${pet.name} · historia ${pet.recordNumber}` : 'Mascota'}
      onClose={() => setOpen(false)}
      onSubmit={(event) => event.preventDefault()}
      loading={loading}
      hideSubmit
      maxWidth="md"
      fullScreenOnMobile
    >
      {pet && (
        <Stack spacing={2}>
          <PetPhoto
            pet={pet}
            onSaved={() => {
              load(pet.petId, { quiet: true });
              onChanged.current?.();
            }}
          />
          {pet.deceasedAt && <Chip color="default" label={`Falleció el ${fDateOnly(pet.deceasedAt)}`} sx={{ alignSelf: 'flex-start' }} />}
          <Grid container spacing={2}>
            <Grid size={HALF}>
              <LabelValue label="Especie" value={pet.speciesName} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Raza" value={pet.breedName} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Sexo" value={optionLabel(SEX_OPTIONS, pet.sex)} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Estado reproductivo" value={optionLabel(REPRODUCTIVE_OPTIONS, pet.reproductiveStatus)} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Nacimiento" value={birth} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Edad" value={pet.age ? ageLabel(pet.age) : null} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Color" value={pet.color} />
            </Grid>
            <Grid size={HALF}>
              <LabelValue label="Microchip" value={pet.microchip} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <LabelValue label="Temperamento" value={pet.temperament} />
            </Grid>
            <Grid size={{ xs: 12 }}>
              <LabelValue label="Alimentación" value={pet.diet} />
            </Grid>
          </Grid>
          <SubCard title="Propietario">
            <Grid container spacing={2}>
              <Grid size={HALF}>
                <LabelValue label="Nombre" value={pet.ownerName} />
              </Grid>
              <Grid size={HALF}>
                <LabelValue label="Móvil" value={pet.ownerMobile} />
              </Grid>
            </Grid>
            <ConversationLinkButton petId={pet.petId} sx={{ mt: 1.5 }} />
          </SubCard>
          {canDo('clinical.appointments.view') && <UpcomingAppointments pet={pet} reloadKey={historyKey} onChanged={reloadHistory} />}
          {canDo('clinical.reminders.view') && <ReminderStatusList petId={pet.petId} reloadKey={historyKey} title="Recordatorios recientes" />}
          {canDo('clinical.consultations.view') && <WeightCurve petId={pet.petId} reloadKey={historyKey} />}
          {canDo('clinical.clinicalRecords.view') && (
            <SubCard
              title="Historia clínica"
              action={
                newRecordButtons.length ? (
                  <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', justifyContent: 'flex-end' }} useFlexGap>
                    {newRecordButtons.map((button, index) => (
                      <Button key={button.label} size="small" variant={index === 0 ? 'contained' : 'outlined'} onClick={button.onClick}>
                        {button.label}
                      </Button>
                    ))}
                  </Stack>
                ) : null
              }
            >
              <ClinicalHistory petId={pet.petId} reloadKey={historyKey} onChanged={reloadHistory} />
            </SubCard>
          )}
          {canDo('clinical.vaccinations.view') && <VaccinationCard petId={pet.petId} reloadKey={historyKey} action={<VaccinationCardPdfButton pet={pet} />} />}
          {canDo('clinical.dewormings.view') && <DewormingCard petId={pet.petId} reloadKey={historyKey} />}
          <AttachmentsSection petId={pet.petId} title="Archivos" reloadKey={historyKey} />
          {canDo('clinical.pets.deceased') && (
            <SubCard title="Fallecimiento">
              {editingDeath ? (
                <FormProvider {...methods}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ alignItems: { sm: 'center' } }}>
                    <DateField name="deceasedAt" label="Fecha de fallecimiento" rules={{ required: 'Falta la fecha.' }} disableFuture />
                    <Button variant="contained" onClick={() => saveDeath()}>
                      Guardar
                    </Button>
                    <Button onClick={() => setEditingDeath(false)}>Cancelar</Button>
                  </Stack>
                </FormProvider>
              ) : (
                <Stack direction="row" spacing={1}>
                  <Button size="small" onClick={() => setEditingDeath(true)}>
                    {pet.deceasedAt ? 'Corregir la fecha' : 'Registrar fallecimiento'}
                  </Button>
                  {pet.deceasedAt && (
                    <Button size="small" color="error" onClick={() => saveDeath(null)}>
                      Quitar
                    </Button>
                  )}
                </Stack>
              )}
            </SubCard>
          )}
        </Stack>
      )}
      <ConsultationDialog ref={consultationDialog} onSaved={reloadHistory} />
      <VaccinationDialog ref={vaccinationDialog} onSaved={reloadHistory} />
      <DewormingDialog ref={dewormingDialog} onSaved={reloadHistory} />
      <PrescriptionDialog ref={prescriptionDialog} onSaved={reloadHistory} />
    </BaseDialog>
  );
});

export default PetDetailDialog;
