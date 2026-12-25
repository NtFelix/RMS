"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/client";
import { ArrowUpRight, ArrowDownRight, Eye } from "lucide-react";
import Link from "next/link";

// Type for the transaction data from Supabase
interface SupabaseTransaction {
  id: string;
  name: string;
  datum: string;
  betrag: string | number;
  ist_einnahmen: boolean;
  Wohnungen: Array<{
    name: string;
  }> | null;  // Array of Wohnungen with name property
}

// Type for the formatted transaction used in the component
interface Transaction {
  id: string;
  name: string;
  datum: string;
  betrag: number;
  ist_einnahmen: boolean;
  wohnung_name: string | null;
}

export function LastTransactionsContainer() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLastTransactions = async () => {
      const supabase = createClient();
      
      try {
        // Fetch the last 8 transactions with apartment names
        const { data, error } = await supabase
          .from("Finanzen")
          .select(`
            id,
            name,
            datum,
            betrag,
            ist_einnahmen,
            Wohnungen ( name )
          `)
          .order("datum", { ascending: false })
          .limit(8);

        if (error) {
          console.error("Error fetching last transactions:", error);
          return;
        }

        // Format the data with proper typing and null checks
        const formattedTransactions: Transaction[] = [];
        
        if (data) {
          for (const item of data) {
            try {
              const betrag = typeof item.betrag === 'string' 
                ? Math.round(parseFloat(item.betrag) * 100) / 100 
                : Number(item.betrag);
              
              formattedTransactions.push({
                id: item.id,
                name: item.name || 'Unbenannte Transaktion',
                datum: item.datum || new Date().toISOString(),
                betrag: isNaN(betrag) ? 0 : betrag,
                ist_einnahmen: Boolean(item.ist_einnahmen),
                // Get the first Wohnung's name if available
                wohnung_name: item.Wohnungen?.[0]?.name || null,
              });
            } catch (error) {
              console.error('Error formatting transaction:', item, error);
            }
          }
        }

        setTransactions(formattedTransactions);
      } catch (error) {
        console.error("Error processing transactions:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchLastTransactions();
  }, []);

  const formatDate = (dateString: string) => {
    if (!dateString) return "-";
    const date = new Date(dateString);
    return date.toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit'
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.abs(amount));
  };

  return (
    <Card className="h-full flex flex-col bg-gray-50 dark:bg-[#22272e] border border-gray-200 dark:border-[#3C4251] shadow-xs rounded-[2rem]">
      <CardHeader className="shrink-0 pb-3 max-md:p-4 max-md:pb-2">
        <div className="flex items-center justify-between max-md:gap-2">
          <div className="max-md:min-w-0">
            <CardTitle className="text-lg">Letzte Transaktionen</CardTitle>
            <p className="text-sm text-muted-foreground mt-1">
              {loading ? "Lade Daten..." : `${transactions.length} neueste Einträge`}
            </p>
          </div>
          <Link href="/finanzen">
            <Button variant="outline" size="sm" className="flex items-center gap-2 max-md:h-10 max-md:min-w-10">
              <Eye className="h-4 w-4" />
              <span className="max-sm:sr-only">Alle anzeigen</span>
            </Button>
          </Link>
        </div>
      </CardHeader>
      <CardContent className="flex-1 p-3 min-h-0 overflow-hidden">
        {loading ? (
          <div className="flex justify-center items-center h-full">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-primary" />
          </div>
        ) : (
          <div className="space-y-2 overflow-y-auto h-full pr-2 max-md:pr-0">
            {transactions.length > 0 ? (
              transactions.map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex items-center justify-between p-3 max-md:p-2.5 max-md:gap-2 rounded-lg border bg-card hover:bg-muted/50 dark:table-row-hover transition-colors"
                >
                  <div className="flex items-center gap-3 max-md:gap-2 flex-1 min-w-0">
                    <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${
                      transaction.ist_einnahmen 
                        ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400' 
                        : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'
                    }`}>
                      {transaction.ist_einnahmen ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <ArrowDownRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate max-md:line-clamp-2 max-md:whitespace-normal max-md:break-words max-md:hyphens-auto">
                        {transaction.name}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{formatDate(transaction.datum)}</span>
                        {transaction.wohnung_name && (
                          <>
                            <span>•</span>
                            <span className="truncate">{transaction.wohnung_name}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-sm font-semibold ${
                      transaction.ist_einnahmen ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'
                    }`}>
                      {transaction.ist_einnahmen ? '+' : '-'}{formatCurrency(transaction.betrag)}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mb-3">
                  <ArrowUpRight className="h-6 w-6 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">Keine Transaktionen gefunden</p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}