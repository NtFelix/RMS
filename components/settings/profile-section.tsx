"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { useRouter } from 'next/navigation'
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { FunctionsHttpError } from "@supabase/supabase-js"
import { createClient } from "@/utils/supabase/client"
import { Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { DeleteAccountOtpModal } from "@/components/modals/delete-account-otp-modal";
import { KontoLoeschenDialog, type LoeschEntscheidungen } from "@/components/settings/konto-loeschen-dialog";
import type { UserProfileWithSubscription } from '@/types/user';
import { getUserProfileForSettings, getBillingAddress, updateBillingAddress } from '@/app/user-profile-actions';
import { useToast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, SelectSeparator } from "@/components/ui/select";
import { BILLING_COUNTRIES, KONTO_LOESCHFRIST_TAGE, ROUTES } from "@/lib/constants";
import { SettingsCard, SettingsSection } from "@/components/settings/shared";

const ProfileSection = () => {
  const supabase = useMemo(() => createClient(), []);
  const { toast } = useToast()
  const router = useRouter()
  const [firstName, setFirstName] = useState<string>("")
  const [lastName, setLastName] = useState<string>("")
  const [loading, setLoading] = useState<boolean>(false)
  const [isSavingBilling, setIsSavingBilling] = useState<boolean>(false);
  const [isBillingAddressLoading, setIsBillingAddressLoading] = useState<boolean>(false);
  const [billingAddress, setBillingAddress] = useState<{
    name: string;
    companyName: string;
    line1: string;
    line2: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  }>({
    name: "",
    companyName: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postal_code: "",
    country: "DE", // Default to Germany
  });
  const [isAddressComplete, setIsAddressComplete] = useState(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false)
  const [showDeleteAccountConfirmModal, setShowDeleteAccountConfirmModal] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const entscheidungen = useRef<LoeschEntscheidungen>({});
  const [codeAbgelehnt, setCodeAbgelehnt] = useState(false);
  const [profile, setProfile] = useState<UserProfileWithSubscription | null>(null);
  const [isFetchingStatus, setIsFetchingStatus] = useState(true);

  useEffect(() => {
    const loadBillingAddress = async () => {
      if (profile?.darf_ansehen && profile.stripe_customer_id) {
        setIsBillingAddressLoading(true);
        try {
          const result = await getBillingAddress(profile.stripe_customer_id);

          if ('error' in result) {
            console.error('Error loading billing address:', result.error);
            return;
          }

          setBillingAddress(prev => ({
            ...prev,
            name: result.name || '',
            companyName: result.companyName || '',
            line1: result.address?.line1 || '',
            line2: result.address?.line2 || '',
            city: result.address?.city || '',
            state: result.address?.state || '',
            postal_code: result.address?.postal_code || '',
            country: result.address?.country || 'DE',
          }));

          if (result.address?.line1 && result.address.city && result.address.postal_code && result.address.country) {
            setIsAddressComplete(true);
          }
        } catch (error) {
          console.error('Error loading billing address:', error);
        } finally {
          setIsBillingAddressLoading(false);
        }
      }
    };

    loadBillingAddress();
  }, [profile?.darf_ansehen, profile?.stripe_customer_id]);

  useEffect(() => {
    supabase.auth.getUser().then(res => {
      const user = res.data.user
      if (user) {
        setFirstName(user.user_metadata?.first_name || "")
        setLastName(user.user_metadata?.last_name || "")
      }
    });
  }, [supabase]);

  const refreshUserProfile = async () => {
    setIsFetchingStatus(true);
    try {
      const userProfileData = await getUserProfileForSettings();
      if ('error' in userProfileData && userProfileData.error) {
        console.error("Failed to fetch profile via server action:", userProfileData.error, userProfileData.details);
        toast({
          title: "Fehler",
          description: `Abo-Details konnten nicht geladen werden: ${userProfileData.error}`,
          variant: "destructive",
        });
        const currentEmail = profile?.email || '';
        setProfile({
          id: profile?.id || '',
          email: currentEmail,
          stripe_subscription_status: 'error',
          currentWohnungenCount: 0,
          activePlan: null,
        } as UserProfileWithSubscription);
      } else {
        setProfile(userProfileData as UserProfileWithSubscription);
      }
    } catch (error) {
      console.error("Exception when calling getUserProfileForSettings:", error);
      toast({
        title: "Fehler",
        description: `Ein unerwarteter Fehler ist aufgetreten (Profil): ${(error as Error).message}`,
        variant: "destructive",
      });
      const currentEmail = profile?.email || '';
      setProfile({
        id: profile?.id || '',
        email: currentEmail,
        stripe_subscription_status: 'error',
        currentWohnungenCount: 0,
        activePlan: null,
      } as UserProfileWithSubscription);
    } finally {
      setIsFetchingStatus(false);
    }
  };

  const handleConfirmDeleteAccount = async (otp: string) => {
    setIsDeleting(true);
    try {
      // 403 = Code falsch oder abgelaufen, 409 = Mitglieder haben sich seit der Auswahl geändert
      const { error: functionError } = await supabase.functions.invoke("delete-user-account", { body: { code: otp, entscheidungen: entscheidungen.current } });

      if (functionError instanceof FunctionsHttpError && functionError.context.status === 403) {
        setCodeAbgelehnt(true);
      } else if (functionError instanceof FunctionsHttpError && functionError.context.status === 409) {
        toast({
          title: "Mitglieder haben sich geändert",
          description: "Ihr Konto wurde nicht gelöscht. Bitte wählen Sie noch einmal, was mit Ihrer Organisation geschieht.",
          variant: "destructive",
        });
        setShowOtpModal(false);
        setShowDeleteAccountConfirmModal(true);
      } else if (functionError) {
        console.error("Error deleting account:", functionError);
        toast({
          title: "Fehler",
          description: "Ihr Konto konnte nicht gelöscht werden. Bitte versuchen Sie es mit einem neuen Code noch einmal.",
          variant: "destructive",
        });
        setShowOtpModal(false);
      } else {
        toast({
          title: "Löschung vorgemerkt",
          description: `Ihr Konto wird in ${KONTO_LOESCHFRIST_TAGE} Tagen endgültig gelöscht. Bis dahin können Sie sich anmelden und die Löschung zurücknehmen.`,
          variant: "success",
        });
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          console.error("Error signing out after account deletion:", signOutError);
        }
        setShowOtpModal(false);
        router.push(ROUTES.LOGIN);
      }
    } catch (error) {
      console.error("Delete account exception:", error);
      toast({
        title: "Fehler",
        description: "Ein unerwarteter Fehler ist beim Löschen des Kontos aufgetreten.",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteAccountInitiation = async (gewaehlt: LoeschEntscheidungen) => {
    if (isDeleting) return;
    entscheidungen.current = gewaehlt;
    setIsDeleting(true);
    setShowOtpModal(false);
    try {
      const { error } = await supabase.auth.reauthenticate();

      if (error) {
        console.error("Reauthentication Initiation Error:", error);
        toast({
          title: "Fehler",
          description: `Fehler bei der erneuten Authentifizierung: ${error.message}`,
          variant: "destructive",
        });
      } else {
        setCodeAbgelehnt(false);
        setShowOtpModal(true);
        toast({
          title: "Erfolg",
          description: "Bestätigungscode wurde an Ihre E-Mail gesendet. Bitte Code unten eingeben.",
          variant: "success",
        });
        setShowDeleteAccountConfirmModal(false);
      }
    } catch (error) {
      console.error("Reauthentication exception:", error);
      toast({
        title: "Fehler",
        description: "Ein unerwarteter Fehler ist bei der erneuten Authentifizierung aufgetreten.",
        variant: "destructive",
      });
      setShowOtpModal(false);
      setShowDeleteAccountConfirmModal(false);
    } finally {
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    refreshUserProfile();
  }, []);

  const handleProfileSave = async () => {
    setLoading(true)
    const { data, error } = await supabase.auth.updateUser({ data: { first_name: firstName, last_name: lastName } })
    setLoading(false)
    if (error) {
      toast({
        title: "Fehler",
        description: "Fehler beim Profil speichern",
        variant: "destructive",
      })
    } else if (data.user) {
      const savedFirstName = data.user.user_metadata.first_name ?? '';
      const savedLastName = data.user.user_metadata.last_name ?? '';
      toast({
        title: "Erfolg",
        description: `Hallo ${savedFirstName} ${savedLastName}, Ihr Profil wurde erfolgreich gespeichert.`,
        variant: "success",
      })
    } else {
      toast({
        title: "Erfolg",
        description: "Profil gespeichert",
        variant: "success",
      })
    }
  }

  const handleBillingAddressSave = async () => {
    if (!profile?.stripe_customer_id) {
      toast({
        title: "Fehler",
        description: "Stripe-Kunden-ID nicht gefunden.",
        variant: "destructive",
      });
      return;
    }

    const requiredFields = [
      billingAddress.name,
      billingAddress.line1,
      billingAddress.city,
      billingAddress.postal_code,
      billingAddress.country
    ];

    const allFieldsFilled = requiredFields.every(field => Boolean(field));

    if (!allFieldsFilled) {
      toast({
        title: "Fehler",
        description: "Bitte füllen Sie alle erforderlichen Adressfelder aus.",
        variant: "destructive",
      });
      return;
    }

    setIsSavingBilling(true);

    try {
      const result = await updateBillingAddress(
        profile.stripe_customer_id,
        {
          name: billingAddress.name,
          address: {
            line1: billingAddress.line1,
            line2: billingAddress.line2 || '',
            city: billingAddress.city,
            state: billingAddress.state || '',
            postal_code: billingAddress.postal_code,
            country: billingAddress.country,
          },
          companyName: billingAddress.companyName || '',
        }
      );

      setIsAddressComplete(allFieldsFilled);

      if (result.success) {
        toast({
          title: "Erfolg",
          description: "Ihre Rechnungsadresse wurde erfolgreich gespeichert.",
          variant: "success",
        });
      } else {
        throw new Error(result.error || "Ein unbekannter Fehler ist aufgetreten.");
      }
    } catch (error) {
      toast({
        title: "Fehler",
        description: `Fehler beim Speichern der Rechnungsadresse: ${(error as Error).message}`,
        variant: "destructive",
      });
    } finally {
      setIsSavingBilling(false);
    }
  };

  return (
    <>
      <div className="space-y-6">
        <SettingsSection
          title="Persönliche Informationen"
          description="Verwalten Sie Ihre Profildaten und persönlichen Informationen."
        >
          <SettingsCard>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Vorname
                </label>
                <Input
                  value={firstName}
                  onChange={e => setFirstName(e.target.value)}
                  className="w-full"
                  disabled={loading}
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                  Nachname
                </label>
                <Input
                  value={lastName}
                  onChange={e => setLastName(e.target.value)}
                  className="w-full"
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Dieser Name wird für die Betriebskostenabrechnung verwendet.
                </p>
              </div>
            </div>
            <div className="flex justify-end mt-6">
              <Button onClick={handleProfileSave} disabled={loading} size="sm">
                {loading ? "Speichern..." : "Profil speichern"}
              </Button>
            </div>
          </SettingsCard>
        </SettingsSection>

        {(isFetchingStatus || profile?.darf_ansehen) && (
          <SettingsSection
            title="Rechnungsadresse"
            description="Verwalten Sie Ihre Rechnungsadresse für Rechnungen."
          >
            <SettingsCard>
              {isFetchingStatus || isBillingAddressLoading ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-20" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-20" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-10 w-full" />
                  </div>
                  <div className="flex justify-end pt-4">
                    <Skeleton className="h-9 w-48" />
                  </div>
                </div>
              ) : (
                <fieldset disabled={!profile?.darf_verwalten} className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="companyName" className="text-sm font-medium leading-none">
                        Firmenname (optional)
                      </label>
                      <Input
                        id="companyName"
                        value={billingAddress.companyName || ''}
                        onChange={(e) => setBillingAddress(prev => ({ ...prev, companyName: e.target.value }))}
                        placeholder="Firmenname"
                        className="w-full"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="name" className="text-sm font-medium leading-none">
                        Name <span className="text-destructive">*</span>
                      </label>
                      <Input
                        id="name"
                        value={billingAddress.name || ''}
                        onChange={(e) => setBillingAddress(prev => ({ ...prev, name: e.target.value }))}
                        placeholder="Vor- und Nachname"
                        className="w-full"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="line1" className="text-sm font-medium leading-none">
                      Straße und Hausnummer <span className="text-destructive">*</span>
                    </label>
                    <Input
                      id="line1"
                      value={billingAddress.line1 || ''}
                      onChange={(e) => setBillingAddress(prev => ({ ...prev, line1: e.target.value }))}
                      placeholder="Musterstraße 123"
                      className="w-full"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="line2" className="text-sm font-medium leading-none">
                      Adresszeile 2 (optional)
                    </label>
                    <Input
                      id="line2"
                      value={billingAddress.line2 || ''}
                      onChange={(e) => setBillingAddress(prev => ({ ...prev, line2: e.target.value }))}
                      placeholder="Zusätzliche Adresszeile"
                      className="w-full"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label htmlFor="postal_code" className="text-sm font-medium leading-none">
                        PLZ <span className="text-destructive">*</span>
                      </label>
                      <Input
                        id="postal_code"
                        value={billingAddress.postal_code || ''}
                        onChange={(e) => setBillingAddress(prev => ({ ...prev, postal_code: e.target.value }))}
                        placeholder="12345"
                        className="w-full"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="city" className="text-sm font-medium leading-none">
                        Stadt <span className="text-destructive">*</span>
                      </label>
                      <Input
                        id="city"
                        value={billingAddress.city || ''}
                        onChange={(e) => setBillingAddress(prev => ({ ...prev, city: e.target.value }))}
                        placeholder="Musterstadt"
                        className="w-full"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="country" className="text-sm font-medium leading-none">
                      Land <span className="text-destructive">*</span>
                    </label>
                    <Select
                      value={billingAddress.country || 'DE'}
                      onValueChange={(value) => setBillingAddress(prev => ({ ...prev, country: value }))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Land auswählen" />
                      </SelectTrigger>
                      <SelectContent className="max-h-[300px] overflow-y-auto">
                        {BILLING_COUNTRIES.dach.map((country) => (
                          <SelectItem key={country.value} value={country.value}>
                            {country.label}
                          </SelectItem>
                        ))}

                        <SelectSeparator className="my-1" />

                        {BILLING_COUNTRIES.europe.map((country) => (
                          <SelectItem key={country.value} value={country.value}>
                            {country.label}
                          </SelectItem>
                        ))}

                        <SelectSeparator className="my-1" />

                        {BILLING_COUNTRIES.other.map((country) => (
                          <SelectItem key={country.value} value={country.value}>
                            {country.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {profile?.darf_verwalten && (
                    <div className="flex justify-end pt-4">
                      <Button
                        onClick={handleBillingAddressSave}
                        disabled={isSavingBilling || !billingAddress.name || !billingAddress.line1 || !billingAddress.postal_code || !billingAddress.city || !billingAddress.country}
                        size="sm"
                      >
                        {isSavingBilling ? "Speichern..." : "Rechnungsadresse speichern"}
                      </Button>
                    </div>
                  )}
                </fieldset>
              )}
            </SettingsCard>
          </SettingsSection>
        )}

        <SettingsSection
          title="Gefährliche Aktionen"
          description="Aktionen, die Ihr Konto dauerhaft beeinträchtigen."
        >
          <SettingsCard className="@container border-destructive/20 bg-destructive/5 hover:bg-destructive/10">
            <div className="space-y-4">
              <div className="flex items-start gap-3 @max-xs:flex-col">
                <div className="p-2 rounded-full bg-destructive/10">
                  <Trash2 className="h-4 w-4 text-destructive" />
                </div>
                <div className="flex-1 space-y-2">
                  <h4 className="text-sm font-medium text-destructive">Konto löschen</h4>
                  <p className="text-sm text-muted-foreground">
                    Ihr Zugang wird sofort gesperrt. Nach {KONTO_LOESCHFRIST_TAGE} Tagen werden alle Ihre Daten, einschließlich Häuser, Wohnungen, Mieter und Finanzdaten, endgültig gelöscht. Bis dahin können Sie die Löschung zurücknehmen.
                  </p>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setShowDeleteAccountConfirmModal(true)}
                    disabled={isDeleting}
                    className="mt-3 @max-xs:w-full"
                  >
                    {isDeleting ? "Wird vorbereitet..." : "Konto löschen"}
                  </Button>
                </div>
              </div>
            </div>
          </SettingsCard>
        </SettingsSection>
      </div>
      <DeleteAccountOtpModal
        isOpen={showOtpModal}
        onOpenChange={setShowOtpModal}
        onConfirm={handleConfirmDeleteAccount}
        isDeleting={isDeleting}
        codeAbgelehnt={codeAbgelehnt}
      />
      <KontoLoeschenDialog
        isOpen={showDeleteAccountConfirmModal}
        onOpenChange={setShowDeleteAccountConfirmModal}
        onConfirm={handleDeleteAccountInitiation}
        isDeleting={isDeleting}
      />
    </>
  )
}

export default ProfileSection;
