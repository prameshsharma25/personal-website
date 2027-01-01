import { vehicleReadout } from './street-car-designs.mjs';

export function createVehicleInstruments(panel) {
  const node = (id) => panel.querySelector(`#${id}`),
    speed = node('vehicle-speed'),
    needle = node('vehicle-needle'),
    fuelNeedle = node('fuel-needle');
  const ns = 'http://www.w3.org/2000/svg',
    scale = node('vehicle-dial-scale');
  for (let value = 0; value <= 160; value += 10) {
    const angle = ((-130 + (value / 160) * 260) * Math.PI) / 180,
      major = value % 40 === 0;
    const line = document.createElementNS(ns, 'line');
    for (const [k, v] of Object.entries({
      x1: 78 + Math.sin(angle) * (major ? 49 : 54),
      y1: 81 - Math.cos(angle) * (major ? 49 : 54),
      x2: 78 + Math.sin(angle) * 60,
      y2: 81 - Math.cos(angle) * 60,
    }))
      line.setAttribute(k, String(v));
    line.setAttribute('class', major ? 'dial-major' : 'dial-minor');
    scale.append(line);
    if (major) {
      const label = document.createElementNS(ns, 'text');
      label.setAttribute('x', String(78 + Math.sin(angle) * 40));
      label.setAttribute('y', String(84 - Math.cos(angle) * 40));
      label.textContent = String(value);
      scale.append(label);
    }
  }
  let last = -Infinity,
    signature = '',
    updates = 0,
    reading = vehicleReadout();
  function update(
    car,
    elapsed,
    throttle = 0,
    handbrake = false,
    force = false
  ) {
    if (!force && elapsed - last < 0.08) return;
    last = elapsed;
    reading = vehicleReadout({
      speed: car.driveSpeed,
      throttle,
      handbrake,
      fuel: car.fuel,
      health: car.health,
      trip: car.tripMeters,
    });
    const text = (id, value) => {
      const el = node(id);
      if (el.textContent !== value) el.textContent = value;
    };
    const next = JSON.stringify([
      reading.mph,
      Math.round(reading.fuel),
      Math.ceil(reading.health),
      reading.gear,
      reading.miles.toFixed(1),
      Math.round(car.nitro ?? 0),
      handbrake,
      reading.lowFuel,
      reading.damaged,
    ]);
    if (next !== signature || force) {
      speed.textContent = String(reading.mph);
      text('vehicle-gear', reading.gear);
      text(
        'vehicle-model',
        car.model?.spec.name ||
          (car.isMotorcycle ? 'RAIL / NITRO MOTORCYCLE' : 'STREET VEHICLE')
      );
      text('vehicle-trip', `${reading.miles.toFixed(1)} MI`);
      text('vehicle-health-value', `${Math.ceil(reading.health)}%`);
      node('vehicle-health-fill').style.width = `${reading.health}%`;
      text('fuel-value', `${Math.round(reading.fuel)}%`);
      node('fuel-fill').style.width = `${reading.fuel}%`;
      node('fuel-panel').classList.toggle('empty', reading.lowFuel);
      node('nitro-panel').classList.toggle('hidden', !car.isMotorcycle);
      text('nitro-value', `${Math.round(car.nitro ?? 0)}%`);
      node('nitro-fill').style.width = `${car.nitro ?? 0}%`;
      text(
        'vehicle-warning',
        reading.damaged
          ? 'SERVICE REQUIRED'
          : reading.lowFuel
            ? 'LOW FUEL'
            : handbrake
              ? 'PARK BRAKE'
              : ''
      );
      panel.setAttribute(
        'aria-label',
        `${car.model?.spec.name || (car.isMotorcycle ? 'Motorcycle' : 'Street vehicle')}: ${reading.mph} miles per hour, ${reading.gear}, fuel ${Math.round(reading.fuel)} percent`
      );
      signature = next;
    }
    needle.setAttribute(
      'transform',
      `rotate(${reading.needle.toFixed(2)} 78 81)`
    );
    fuelNeedle.setAttribute(
      'transform',
      `rotate(${-60 + reading.fuel * 1.2} 27 48)`
    );
    updates++;
  }
  return { update, diagnostics: () => ({ ...reading, updates }) };
}
