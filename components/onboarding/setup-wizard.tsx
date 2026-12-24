'use client';

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowRight, Building2, ChevronLeft, Compass, Loader2, User, type LucideIcon } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { BRAND_NAME, LOGO_URL } from '@/lib/constants';
import { cn } from '@/lib/utils';
import { usePostHog } from 'posthog-js/react';
import { hasTourContent, markTourCompleted, useOnboardingStore } from '@/hooks/use-onboarding-store';

/** Answer of GET /api/user/setup, loaded by OnboardingTourGate. */
export interface SetupData {
    stripeCustomerId: string | null;
    firstName: string;
    lastName: string;
    billingAddress: {
        address: {
            line1?: string;
            line2?: string | null;
            city?: string;
            postal_code?: string;
            country?: string;
        };
    } | null;
}

interface SetupWizardProps {
    isOpen: boolean;
    initialData: SetupData;
    onComplete: () => void;
}

type Step = 'welcome' | 'name' | 'address' | 'tour_prompt';
type Field = 'firstName' | 'lastName' | 'street' | 'postalCode' | 'city';

const STEP_TITLES: Record<Step, { title: string; description: string }> = {
    welcome: {
        title: `Willkommen bei ${BRAND_NAME}`,
        description: 'Mit ein paar Angaben ist Ihr Konto startklar. Alles lässt sich später in den Einstellungen ändern.',
    },
    name: {
        title: 'Wie heißen Sie?',
        description: 'Ihr Name erscheint als Absender auf Ihren Abrechnungen.',
    },
    address: {
        title: 'Wie lautet Ihre Anschrift?',
        description: 'Sie erscheint als Absenderadresse auf Ihren Abrechnungen. Sie können diesen Schritt auch leer lassen.',
    },
    tour_prompt: {
        title: 'Möchten Sie eine kurze Einführung?',
        description: 'Wir zeigen Ihnen, wie Sie Haus, Wohnung, Zähler und Mieter anlegen und eine Abrechnung erstellen.',
    },
};

export function SetupWizard({ isOpen, initialData, onComplete }: SetupWizardProps) {
    const { toast } = useToast();
    const posthog = usePostHog();
    const formId = useId();
    const tourSteps = useOnboardingStore((s) => s.steps);
    const [step, setStep] = useState<Step>('welcome');
    const [isSaving, setIsSaving] = useState(false);
    const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});

    const storedAddress = initialData.billingAddress?.address;
    const [firstName, setFirstName] = useState(initialData.firstName);
    const [lastName, setLastName] = useState(initialData.lastName);
    const [street, setStreet] = useState(storedAddress?.line1 ?? '');
    const [postalCode, setPostalCode] = useState(storedAddress?.postal_code ?? '');
    const [city, setCity] = useState(storedAddress?.city ?? '');
    // The wizard has no field for the country: keep the stored one instead of moving the user to Germany
    const country = storedAddress?.country || 'DE';

    // The address belongs to the Stripe customer, without one there is nowhere to save it
    const hasAddressStep = initialData.stripeCustomerId !== null;
    const stepOrder: Step[] = hasAddressStep
        ? ['welcome', 'name', 'address', 'tour_prompt']
        : ['welcome', 'name', 'tour_prompt'];
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    const { title, description } = STEP_TITLES[step];

    const fieldId = (field: Field) => `${formId}-${field}`;

    // The first invalid field gets the focus, so the message is read out and the user can type right away
    useEffect(() => {
        const invalid = (['firstName', 'lastName', 'street', 'postalCode', 'city'] as const).find((field) => errors[field]);
        if (invalid) document.getElementById(`${formId}-${invalid}`)?.focus();
    }, [errors, formId]);

    const goToStep = (next: Step) => {
        setErrors({});
        setStep(next);
    };

    const finishSetup = () => {
        // Members without access to the modules of the tour have nothing to be shown
        if (hasTourContent(tourSteps)) goToStep('tour_prompt');
        else onComplete();
    };

    const save = async (body: Record<string, unknown>) => {
        setIsSaving(true);
        try {
            const response = await fetch('/api/user/setup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!response.ok) throw new Error(`Status ${response.status}`);
            const result: { addressSaved?: boolean } = await response.json();
            if (result.addressSaved === false) {
                toast({
                    title: 'Anschrift nicht gespeichert',
                    description: 'Ihr Name ist gespeichert, die Anschrift nicht. Bitte tragen Sie sie in den Einstellungen unter „Profil“ nach.',
                    variant: 'destructive',
                });
            }
            finishSetup();
        } catch (error) {
            console.error('Failed to save setup data:', error);
            toast({
                title: 'Speichern fehlgeschlagen',
                description: 'Ihre Angaben konnten nicht gespeichert werden. Bitte versuchen Sie es erneut.',
                variant: 'destructive',
            });
        } finally {
            setIsSaving(false);
        }
    };

    const name = { firstName: firstName.trim(), lastName: lastName.trim() };

    const handleNameSubmit = (event: FormEvent) => {
        event.preventDefault();
        const found: typeof errors = {};
        if (!name.firstName) found.firstName = 'Bitte geben Sie Ihren Vornamen ein.';
        if (!name.lastName) found.lastName = 'Bitte geben Sie Ihren Nachnamen ein.';
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        if (hasAddressStep) goToStep('address');
        else void save(name);
    };

    const handleAddressSubmit = (event: FormEvent) => {
        event.preventDefault();
        const address = { line1: street.trim(), postalCode: postalCode.trim(), city: city.trim() };
        if (!address.line1 && !address.postalCode && !address.city) {
            setErrors({});
            void save(name);
            return;
        }
        const found: typeof errors = {};
        if (!address.line1) found.street = 'Bitte geben Sie Straße und Hausnummer ein.';
        if (!address.postalCode) found.postalCode = 'Bitte geben Sie die PLZ ein.';
        else if (country === 'DE' && !/^\d{5}$/.test(address.postalCode)) found.postalCode = 'Die PLZ hat 5 Ziffern.';
        if (!address.city) found.city = 'Bitte geben Sie den Ort ein.';
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        void save({ ...name, address: { ...address, line2: storedAddress?.line2 ?? null, country } });
    };

    const handleTourChoice = (start: boolean) => {
        posthog?.capture('mietevo_web_product_guide', {
            mode: start ? 'started' : 'declined',
            progress: 0,
            total_steps: tourSteps.length,
            source: 'setup_wizard',
        });
        if (start) useOnboardingStore.getState().resetTour();
        // So the tour does not start by itself next time
        else void markTourCompleted();
        onComplete();
    };

    const field = (key: Field, label: string, value: string, onChange: (value: string) => void, placeholder: string, autoComplete: string, className?: string) => (
        <div className={cn('space-y-2', className)}>
            <label className="text-sm font-medium" htmlFor={fieldId(key)}>{label}</label>
            <Input
                id={fieldId(key)}
                autoFocus={key === 'firstName' || key === 'street'}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                autoComplete={autoComplete}
                maxLength={key === 'postalCode' ? 20 : key === 'street' ? 200 : 100}
                disabled={isSaving}
                aria-invalid={errors[key] ? true : undefined}
                aria-describedby={errors[key] ? `${fieldId(key)}-error` : undefined}
            />
            {errors[key] && (
                <p id={`${fieldId(key)}-error`} className="text-xs text-destructive">{errors[key]}</p>
            )}
        </div>
    );

    return (
        // Closing by Escape or a click outside is off: the wizard ends with one of its buttons
        <Dialog open={isOpen} onOpenChange={() => { }}>
            <DialogContent hideCloseButton className="sm:max-w-[780px] p-0 md:p-0 overflow-hidden gap-0">
                <div className="flex min-h-[520px]">
                    {/* Left Panel - Steps */}
                    <div className="flex-1 min-w-0 p-6 md:p-8 relative flex flex-col">
                        <div
                            role="progressbar"
                            aria-label="Fortschritt der Einrichtung"
                            aria-valuemin={1}
                            aria-valuemax={stepOrder.length}
                            aria-valuenow={stepOrder.indexOf(step) + 1}
                            className="flex gap-1"
                        >
                            {stepOrder.map((entry, index) => (
                                <div
                                    key={entry}
                                    className={cn(
                                        'h-1 flex-1 rounded-full transition-colors duration-500',
                                        index <= stepOrder.indexOf(step) ? 'bg-primary' : 'bg-muted',
                                    )}
                                />
                            ))}
                        </div>

                        <div key={step} className="animate-fade-in flex-1 flex flex-col gap-6 pt-6">
                            <div>
                                {step === 'welcome' && (
                                    <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-5 p-2.5">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={LOGO_URL} alt="" className="w-full h-full object-contain" />
                                    </div>
                                )}
                                {(step === 'name' || step === 'address') && (
                                    <button
                                        type="button"
                                        onClick={() => goToStep(step === 'name' ? 'welcome' : 'name')}
                                        disabled={isSaving}
                                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mb-5 cursor-pointer"
                                    >
                                        <ChevronLeft className="h-3 w-3" aria-hidden="true" />
                                        Zurück
                                    </button>
                                )}
                                <DialogTitle className="text-2xl font-bold tracking-tight mb-2">{title}</DialogTitle>
                                <DialogDescription className="leading-relaxed">{description}</DialogDescription>
                            </div>

                            {step === 'welcome' && (
                                <>
                                    <div className="space-y-3">
                                        <FeatureItem icon={User} title="Ihr Name" description="Absender auf Ihren Abrechnungen" />
                                        {hasAddressStep && (
                                            <FeatureItem icon={Building2} title="Ihre Anschrift" description="Absenderadresse auf Ihren Abrechnungen" />
                                        )}
                                    </div>
                                    <Actions>
                                        <Button size="lg" className="w-full gap-2 cursor-pointer" disabled={isSaving} onClick={() => goToStep('name')}>
                                            Jetzt starten
                                            <ArrowRight className="h-4 w-4" aria-hidden="true" />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="lg"
                                            className="w-full cursor-pointer"
                                            disabled={isSaving}
                                            onClick={() => void save({ skipSetup: true })}
                                        >
                                            Später einrichten
                                        </Button>
                                    </Actions>
                                </>
                            )}

                            {step === 'name' && (
                                <form noValidate className="flex-1 flex flex-col gap-4" onSubmit={handleNameSubmit}>
                                    {field('firstName', 'Vorname', firstName, setFirstName, 'z. B. Maria', 'given-name')}
                                    {field('lastName', 'Nachname', lastName, setLastName, 'z. B. Mustermann', 'family-name')}
                                    <Actions>
                                        <SubmitButton isSaving={isSaving}>{hasAddressStep ? 'Weiter' : 'Speichern'}</SubmitButton>
                                    </Actions>
                                </form>
                            )}

                            {step === 'address' && (
                                <form noValidate className="flex-1 flex flex-col gap-4" onSubmit={handleAddressSubmit}>
                                    {field('street', 'Straße und Hausnummer', street, setStreet, 'z. B. Musterweg 1', 'address-line1')}
                                    <div className="grid grid-cols-5 gap-3">
                                        {field('postalCode', 'PLZ', postalCode, setPostalCode, '12345', 'postal-code', 'col-span-2')}
                                        {field('city', 'Ort', city, setCity, 'z. B. Berlin', 'address-level2', 'col-span-3')}
                                    </div>
                                    <Actions>
                                        <SubmitButton isSaving={isSaving}>Speichern</SubmitButton>
                                    </Actions>
                                </form>
                            )}

                            {step === 'tour_prompt' && (
                                <Actions>
                                    <Button size="lg" className="w-full cursor-pointer gap-2" onClick={() => handleTourChoice(true)}>
                                        <Compass className="h-4 w-4" aria-hidden="true" />
                                        Einführung starten
                                    </Button>
                                    <Button variant="outline" size="lg" className="w-full cursor-pointer" onClick={() => handleTourChoice(false)}>
                                        Selbst entdecken
                                    </Button>
                                </Actions>
                            )}
                        </div>
                    </div>

                    {/* Right Panel - Preview */}
                    <div className="hidden md:flex w-72 shrink-0 bg-muted/30 border-l border-border flex-col p-6 md:p-8">
                        <div className="relative flex-1 flex flex-col items-center justify-center">
                            <div className="absolute -top-12 -left-12 w-64 h-64 bg-primary/[0.03] rounded-full blur-3xl pointer-events-none" />
                            <div className="absolute -bottom-12 -right-12 w-48 h-48 bg-primary/[0.03] rounded-full blur-3xl pointer-events-none" />

                            <div className="mb-4 text-center">
                                <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground/60 font-semibold mb-1">
                                    Vorschau
                                </p>
                                <p className="text-[10px] text-muted-foreground/60 leading-relaxed">
                                    Ihre Daten für die Abrechnungen
                                </p>
                            </div>

                            <div className="relative w-full max-w-[220px] aspect-[210/297] rounded-3xl border shadow-sm bg-card flex flex-col">
                                {/* Paper header */}
                                <div className="shrink-0 px-5 pt-5 pb-3">
                                    <div className="h-1.5 w-16 bg-muted rounded-full" />
                                </div>

                                {/* Sender section */}
                                <div className="shrink-0 px-5 pb-4">
                                    <div className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold mb-2">
                                        Absender
                                    </div>
                                    <div className="text-sm font-bold text-foreground leading-tight transition-all duration-300">
                                        {fullName || 'Ihr Name'}
                                    </div>
                                    {hasAddressStep && (
                                        <>
                                            <p className="text-xs text-muted-foreground leading-tight mt-0.5 transition-all duration-300">
                                                {street.trim() || 'Musterstraße 123'}
                                            </p>
                                            <p className="text-xs text-muted-foreground font-medium leading-tight transition-all duration-300">
                                                {(postalCode.trim() || city.trim()) ? `${postalCode.trim()} ${city.trim()}`.trim() : '12345 Berlin'}
                                            </p>
                                        </>
                                    )}
                                </div>

                                {/* Content lines */}
                                <div className="flex-1 space-y-2.5 px-5 pb-5">
                                    <div className="h-1.5 w-full bg-muted/50 rounded-full" />
                                    <div className="h-1.5 w-3/4 bg-muted/50 rounded-full" />
                                    <div className="h-1.5 w-1/2 bg-muted/50 rounded-full" />
                                    <div className="h-1.5 w-5/6 bg-muted/50 rounded-full" />
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}

function Actions({ children }: { children: ReactNode }) {
    return <div className="flex-1 flex flex-col justify-end gap-2">{children}</div>;
}

function SubmitButton({ isSaving, children }: { isSaving: boolean; children: ReactNode }) {
    return (
        <Button type="submit" size="lg" className="w-full cursor-pointer gap-2" disabled={isSaving}>
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {isSaving ? 'Wird gespeichert…' : children}
        </Button>
    );
}

function FeatureItem({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
    return (
        <div className="flex items-start gap-4">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted transition-colors">
                <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
            </div>
            <div className="space-y-1 min-w-0">
                <p className="font-semibold leading-none text-sm">{title}</p>
                <p className="text-sm text-muted-foreground">{description}</p>
            </div>
        </div>
    );
}
