import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { X, Camera, MapPin, Loader2 } from 'lucide-react';
import CameraCapture from '@/components/driver/CameraCapture';
import { filterDriverRoster } from '@/lib/driverAccess';
import { captureUploadLocation } from '@/lib/attachUploadLocation';

export default function FuelLogModal({ log, vehicles, users, currentUser, fuelCards = [], onSave, onClose }) {
  const isAdmin = currentUser?.role === 'admin' || ['owner', 'executive', 'fleet_manager', 'fleet_coordinator'].includes(currentUser?.role);
  const drivers = filterDriverRoster(users);
  const [locating, setLocating] = useState(false);

  const [form, setForm] = useState({
    vehicle_id: log?.vehicle_id || '',
    driver_id: log?.driver_id || (!isAdmin ? currentUser?.id : ''),
    date: log?.date || new Date().toISOString().slice(0, 10),
    gallons: log?.gallons || '',
    price_per_gallon: log?.price_per_gallon || '',
    total_cost: log?.total_cost || '',
    odometer_reading: log?.odometer_reading || '',
    location: log?.location || '',
    lat: log?.lat ?? null,
    lng: log?.lng ?? null,
    location_address: log?.location_address || '',
    location_accuracy_m: log?.location_accuracy_m ?? null,
    location_captured_at: log?.location_captured_at || '',
    fuel_type: log?.fuel_type || 'diesel',
    notes: log?.notes || '',
    receipt_photo_url: log?.receipt_photo_url || '',
    fuel_card_id: log?.fuel_card_id || '',
  });

  const set = (k, v) => {
    const updated = { ...form, [k]: v };
    if ((k === 'gallons' || k === 'price_per_gallon') && updated.gallons && updated.price_per_gallon) {
      updated.total_cost = (Number(updated.gallons) * Number(updated.price_per_gallon)).toFixed(2);
    }
    setForm(updated);
  };

  const applyLocation = async () => {
    setLocating(true);
    const loc = await captureUploadLocation();
    setForm((prev) => ({
      ...prev,
      ...loc,
      location: loc.location_address || loc.location || prev.location,
    }));
    setLocating(false);
  };

  useEffect(() => {
    if (!log?.lat) applyLocation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...form,
      gallons: Number(form.gallons),
      price_per_gallon: Number(form.price_per_gallon),
      total_cost: Number(form.total_cost),
      odometer_reading: form.odometer_reading ? Number(form.odometer_reading) : null,
      lat: form.lat != null ? Number(form.lat) : null,
      lng: form.lng != null ? Number(form.lng) : null,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">{log ? 'Edit Fuel Log' : 'Log Fuel Purchase'}</h2>
          <Button size="icon" variant="ghost" onClick={onClose}><X className="w-5 h-5" /></Button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label>Vehicle *</Label>
              <Select value={form.vehicle_id} onValueChange={v => set('vehicle_id', v)}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="Select vehicle" /></SelectTrigger>
                <SelectContent>
                  {vehicles.map(v => <SelectItem key={v.id} value={v.id}>Unit #{v.unit_number}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Date *</Label>
              <Input type="date" value={form.date} onChange={e => set('date', e.target.value)} required className="mt-1" />
            </div>
            {isAdmin && (
              <div className="col-span-2">
                <Label>Driver</Label>
                <Select value={form.driver_id} onValueChange={v => set('driver_id', v)}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Select driver" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={null}>None</SelectItem>
                    {drivers.map(d => <SelectItem key={d.id} value={d.id}>{d.full_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <Label>Gallons *</Label>
              <Input type="number" step="0.001" value={form.gallons} onChange={e => set('gallons', e.target.value)} required className="mt-1" />
            </div>
            <div>
              <Label>Price/Gallon *</Label>
              <Input type="number" step="0.001" value={form.price_per_gallon} onChange={e => set('price_per_gallon', e.target.value)} required className="mt-1" placeholder="$0.000" />
            </div>
            <div>
              <Label>Total Cost *</Label>
              <Input type="number" step="0.01" value={form.total_cost} onChange={e => set('total_cost', e.target.value)} required className="mt-1 bg-amber-50 font-bold" />
            </div>
            <div>
              <Label>Odometer Reading</Label>
              <Input type="number" value={form.odometer_reading} onChange={e => set('odometer_reading', e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label>Fuel Type</Label>
              <Select value={form.fuel_type} onValueChange={v => set('fuel_type', v)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="diesel">Diesel</SelectItem>
                  <SelectItem value="gasoline">Gasoline</SelectItem>
                  <SelectItem value="DEF">DEF</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> Location (GPS + address)</Label>
                <button
                  type="button"
                  onClick={applyLocation}
                  disabled={locating}
                  className="text-xs font-bold text-amber-700 hover:underline disabled:opacity-50"
                >
                  {locating ? 'Locating…' : 'Refresh GPS'}
                </button>
              </div>
              <Input
                value={form.location_address || form.location}
                onChange={e => {
                  set('location', e.target.value);
                  set('location_address', e.target.value);
                }}
                className="mt-1"
                placeholder="Closest address attaches automatically"
              />
              {form.lat != null && form.lng != null && (
                <p className="text-[11px] text-slate-500 mt-1">
                  GPS {Number(form.lat).toFixed(5)}, {Number(form.lng).toFixed(5)}
                  {form.location_accuracy_m != null ? ` · ±${form.location_accuracy_m}m` : ''}
                </p>
              )}
              {form.location_error && (
                <p className="text-[11px] text-amber-700 mt-1">{form.location_error}</p>
              )}
            </div>
            {fuelCards.length > 0 && (
              <div className="col-span-2">
                <Label>Fuel card</Label>
                <Select value={form.fuel_card_id || ''} onValueChange={v => set('fuel_card_id', v)}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Optional" /></SelectTrigger>
                  <SelectContent>
                    {fuelCards.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.label || c.network} ****{c.last_four}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <div>
            <Label className="flex items-center gap-1"><Camera className="w-3.5 h-3.5" /> Receipt photo</Label>
            <div className="mt-2">
              <CameraCapture
                label="Scan receipt"
                onCapture={async (url) => {
                  set('receipt_photo_url', url);
                  await applyLocation();
                }}
              />
              {form.receipt_photo_url && (
                <img src={form.receipt_photo_url} alt="Receipt" className="mt-2 rounded-lg max-h-36 object-cover border border-slate-200" />
              )}
            </div>
          </div>
          <div>
            <Label>Notes</Label>
            <Textarea value={form.notes} onChange={e => set('notes', e.target.value)} className="mt-1" rows={2} />
          </div>
          <div className="flex gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose} className="flex-1">Cancel</Button>
            <Button type="submit" className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-900 font-bold" disabled={locating}>
              {locating ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              {log ? 'Update Log' : 'Save Fuel Log'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
