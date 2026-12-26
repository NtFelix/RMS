'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BRAND_NAME } from '@/lib/constants';
import { trackFAQQuestionExpanded } from '@/lib/posthog-landing-events';
import { faqItems } from './faq-items';

export { faqItems };

export function FAQ() {
    const [openIndex, setOpenIndex] = useState<number | null>(null);

    return (
        <section className="py-16 px-4" id="faq">
            <div className="max-w-3xl mx-auto">
                <div className="text-center mb-12">
                    <h2 className="text-3xl font-bold mb-4">Häufig gestellte Fragen</h2>
                    <p className="text-muted-foreground text-lg">
                        Hier finden Sie Antworten auf die wichtigsten Fragen zu {BRAND_NAME}.
                    </p>
                </div>

                <div className="space-y-4">
                    {faqItems.map((item, index) => (
                        <div
                            key={index}
                            className={cn(
                                "border rounded-2xl overflow-hidden transition-all duration-200",
                                openIndex === index
                                    ? "bg-primary/5 border-primary/20 shadow-xs"
                                    : "bg-card hover:bg-muted/50 border-border"
                            )}
                        >
                            <button
                                onClick={() => {
                                    const isExpanding = openIndex !== index;
                                    if (isExpanding) {
                                        trackFAQQuestionExpanded(item.question, index);
                                    }
                                    setOpenIndex(isExpanding ? index : null);
                                }}
                                className="flex items-center justify-between w-full p-6 text-left"
                            >
                                <span className="text-lg font-medium pr-8">
                                    {item.question}
                                </span>
                                <motion.div
                                    animate={{ rotate: openIndex === index ? 180 : 0 }}
                                    transition={{ duration: 0.2 }}
                                    className={cn(
                                        "shrink-0 rounded-full p-1",
                                        openIndex === index ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                                    )}
                                >
                                    <ChevronDown className="w-5 h-5" />
                                </motion.div>
                            </button>

                            <AnimatePresence initial={false}>
                                {openIndex === index && (
                                    <motion.div
                                        initial={{ height: 0, opacity: 0 }}
                                        animate={{ height: "auto", opacity: 1 }}
                                        exit={{ height: 0, opacity: 0 }}
                                        transition={{ duration: 0.3, ease: "easeInOut" }}
                                    >
                                        <div className="px-6 pb-6 text-muted-foreground leading-relaxed">
                                            {item.answer}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}
