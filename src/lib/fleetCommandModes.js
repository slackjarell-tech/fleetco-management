/** Fleet Command — road vehicles, trailers, and medical courier */

export const MILE_SEGMENTS = [
  { id: 'first_mile', label: 'First-Mile', blurb: 'Pickup or short haul into a hub' },
  { id: 'middle_mile', label: 'Middle-Mile', blurb: 'Hub-to-hub or longer road movement' },
  { id: 'last_mile', label: 'Final-Mile', blurb: 'Delivery to the end customer or destination' },
];

export const TRANSPORT_MODES = [
  { id: 'car', label: 'Car', group: 'Power unit' },
  { id: 'truck', label: 'Truck', group: 'Power unit' },
  { id: 'cargo_van', label: 'Cargo Van', group: 'Power unit' },
  { id: 'medical_courier', label: 'Medical Courier', group: 'Specialty' },
  { id: 'trailer_dry_van', label: 'Dry Van Trailer', group: 'Trailer' },
  { id: 'trailer_reefer', label: 'Reefer Trailer', group: 'Trailer' },
  { id: 'trailer_flatbed', label: 'Flatbed Trailer', group: 'Trailer' },
  { id: 'trailer_step_deck', label: 'Step Deck Trailer', group: 'Trailer' },
  { id: 'trailer_lowboy', label: 'Lowboy / RGN Trailer', group: 'Trailer' },
  { id: 'trailer_tanker', label: 'Tanker Trailer', group: 'Trailer' },
  { id: 'trailer_chassis', label: 'Container Chassis', group: 'Trailer' },
  { id: 'trailer_curtain', label: 'Curtain Side Trailer', group: 'Trailer' },
  { id: 'trailer_dump', label: 'Dump Trailer', group: 'Trailer' },
  { id: 'trailer_livestock', label: 'Livestock Trailer', group: 'Trailer' },
  { id: 'trailer_car_hauler', label: 'Car Hauler Trailer', group: 'Trailer' },
];

export function modeLabel(id) {
  return TRANSPORT_MODES.find((m) => m.id === id)?.label || id || 'Unspecified';
}

export function segmentLabel(id) {
  return MILE_SEGMENTS.find((s) => s.id === id)?.label || id || 'All segments';
}

/** All vehicle and trailer modes apply across every mile segment. */
export function modesForSegment(_segmentId) {
  return TRANSPORT_MODES;
}
