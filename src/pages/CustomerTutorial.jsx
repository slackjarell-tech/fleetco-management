import React from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen, Map, MapPin, ListOrdered, LayoutDashboard, LogIn, ArrowRight, CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';

const STEPS = [
  {
    id: 'login',
    icon: LogIn,
    title: '1. Sign in to your portal',
    body: 'Go to fleetcomanagement.org and open Client Portal. Use the email and temporary password from your welcome message. On first login you will set your own password.',
    image: '/tutorial/01-login.jpg',
    imageAlt: 'FleetCo login page on the live website',
    cta: { label: 'Open login', to: '/login' },
  },
  {
    id: 'dashboard',
    icon: LayoutDashboard,
    title: '2. Start from your dashboard',
    body: 'After login you land on your company dashboard. Use Getting Started to add vehicles and drivers, open Fleet Command for dispatch, or jump into any module from the left sidebar.',
    image: '/tutorial/02-dashboard.jpg',
    imageAlt: 'Customer dashboard on the live FleetCo portal',
    cta: { label: 'Go to dashboard', to: '/portal' },
  },
  {
    id: 'fleet-command',
    icon: Map,
    title: '3. Dispatch with Fleet Command',
    body: 'Fleet Command is your ops board. Check the health bar for Unassigned → Assigned → Out for delivery → Completed → Exceptions, then use the dispatch board to pick a route, review the manifest, and open the map tab.',
    image: '/tutorial/03-fleet-command.jpg',
    imageAlt: 'Fleet Command ops health and filters on the live website',
    secondaryImage: '/tutorial/03b-fleet-command-board.jpg',
    secondaryAlt: 'Fleet Command dispatch board on the live website',
    cta: { label: 'Open Fleet Command', to: '/portal/fleet-command' },
  },
  {
    id: 'routes',
    icon: ListOrdered,
    title: '4. Build a route',
    body: 'Use Route Builder to name a run, pick the date, add stops (or import a CSV manifest), assign a driver and vehicle, then publish. The route appears in Fleet Command for that day.',
    image: '/tutorial/05-route-builder.jpg',
    imageAlt: 'Route Builder screen on the live FleetCo portal',
    cta: { label: 'Open Route Builder', to: '/portal/route-builder' },
  },
  {
    id: 'territories',
    icon: MapPin,
    title: '5. Create territories with ZIP codes',
    body: 'Open Company Territories, click Add territory by ZIP, give it any name you want (for example “North Dallas”), enter one or more 5-digit ZIP codes, and save. FleetCo maps those ZIPs onto your company coverage map.',
    image: '/tutorial/04b-territories-form.jpg',
    imageAlt: 'Create ZIP territory form on the live website',
    secondaryImage: '/tutorial/04-territories.jpg',
    secondaryAlt: 'Company territories map on the live website',
    cta: { label: 'Open territories', to: '/portal/company-territories' },
  },
  {
    id: 'manual',
    icon: BookOpen,
    title: '6. Dig deeper in the Customer Manual',
    body: 'The full Customer Manual covers fleet, fuel, compliance, payroll, loads, and more — with searchable modules you can print or download.',
    image: '/tutorial/06-manual.jpg',
    imageAlt: 'Customer Manual table of contents on the live website',
    cta: { label: 'Open Customer Manual', to: '/portal/manual' },
  },
];

function Shot({ src, alt }) {
  return (
    <figure className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-sm">
      <img
        src={src}
        alt={alt}
        className="w-full h-auto object-cover object-top max-h-[420px]"
        loading="lazy"
      />
      <figcaption className="px-3 py-2 text-[11px] text-slate-500 bg-white border-t border-slate-100">
        Screenshot from the live FleetCo website
      </figcaption>
    </figure>
  );
}

export default function CustomerTutorial() {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-amber-950 text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400 mb-2">
            Customer walkthrough
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            How to use FleetCo
          </h1>
          <p className="mt-3 text-slate-300 text-sm sm:text-base max-w-2xl leading-relaxed">
            A short visual guide for customer portal users — login, dashboard, Fleet Command,
            Route Builder, ZIP territories, and the full manual. Photos below are from the live site.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <Link to="/portal/fleet-command">
              <Button className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold">
                Open Fleet Command <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </Link>
            <Link to="/portal/manual">
              <Button variant="outline" className="border-slate-500 text-white hover:bg-slate-800">
                Full Customer Manual
              </Button>
            </Link>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <div className="font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> Quick tip
          </div>
          <p className="mt-1 text-emerald-800/90">
            Customer accounts only see their own company data. Your login email is the one FleetCo
            provisioned for your organization — ask support@fleetcomanagement.org if you need a password reset.
          </p>
        </div>

        {STEPS.map((step) => {
          const Icon = step.icon;
          return (
            <section key={step.id} id={step.id} className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <div className="space-y-3 order-2 lg:order-1">
                <div className="flex items-center gap-2 text-amber-600">
                  <Icon className="w-5 h-5" />
                  <h2 className="text-xl font-black text-slate-900">{step.title}</h2>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{step.body}</p>
                {step.cta && (
                  <Link to={step.cta.to}>
                    <Button className="bg-slate-900 hover:bg-slate-800 text-white font-bold mt-1">
                      {step.cta.label} <ArrowRight className="w-4 h-4 ml-1" />
                    </Button>
                  </Link>
                )}
              </div>
              <div className="space-y-3 order-1 lg:order-2">
                <Shot src={step.image} alt={step.imageAlt} />
                {step.secondaryImage ? (
                  <Shot src={step.secondaryImage} alt={step.secondaryAlt || step.imageAlt} />
                ) : null}
              </div>
            </section>
          );
        })}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-3">
          <h2 className="text-lg font-black text-slate-900">Need help while you train a customer?</h2>
          <p className="text-sm text-slate-600 max-w-xl mx-auto">
            Share this page link after they can sign in: <span className="font-mono text-xs bg-slate-100 px-2 py-1 rounded">/portal/tutorial</span>
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Link to="/portal">
              <Button variant="outline">Back to portal</Button>
            </Link>
            <a href="mailto:support@fleetcomanagement.org">
              <Button className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold">Email support</Button>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
