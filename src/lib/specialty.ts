/* Specialties of the backend (enum Specialty, GET /doctors/?specialty=) with their labels and icons. */
import type { Specialty } from '../api/types'
import type { IconName } from '../ui/Icon'

export const SPECIALTY: Record<Specialty, { label: string; icon: IconName }> = {
  nevropatolog: { label: 'Nevrolog', icon: 'brain' },
  kardiolog: { label: 'Kardiolog', icon: 'heart' },
  terapevt: { label: 'Terapevt', icon: 'steth' },
  urolog: { label: 'Urolog', icon: 'kidney' },
  endokrinolog: { label: 'Endokrinolog', icon: 'drop' },
  gastroenterolog: { label: 'Gastroenterolog', icon: 'stomach' },
  pulmonolog: { label: 'Pulmonolog', icon: 'lungs' },
  oftalmolog: { label: 'Oftalmolog', icon: 'eyeplus' },
  travmatolog: { label: 'Travmatolog', icon: 'bone' },
  pediatr: { label: 'Pediatr', icon: 'baby' },
  lor: { label: 'LOR', icon: 'ear' },
  ginekolog: { label: 'Ginekolog', icon: 'steth' },
  dermatolog: { label: 'Dermatolog', icon: 'steth' },
  psixoterapevt: { label: 'Psixoterapevt', icon: 'brain' },
}
export const specialtyOf = (s: string) => SPECIALTY[s as Specialty] ?? { label: s, icon: 'steth' as IconName }
/** Lower-case label for running text: "Rahimova Dilnoza, kardiolog". */
export const specLabel = (s: string) => specialtyOf(s).label.toLowerCase()
