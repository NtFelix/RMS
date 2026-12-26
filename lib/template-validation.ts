import { TemplatePayload } from '@/types/template';
import {
  MENTION_VARIABLES,
  TEMPLATE_CATEGORIES,
  getBedingungVariablesForTemplateCategory,
  getMentionVariablesForTemplateCategory,
} from '@/lib/template-constants';
import { pruefeBedingungen } from '@/lib/vorlagen/bedingungen';
import { JSONContent } from '@tiptap/react';

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

/**
 * Validate template data before saving
 */
export function validateTemplate(templateData: Partial<TemplatePayload>): ValidationResult {
  const errors: ValidationError[] = [];

  // Validate title
  if (templateData.titel === undefined || templateData.titel === null || templateData.titel === '') {
    errors.push({
      field: 'titel',
      message: 'Titel ist erforderlich'
    });
  } else if (typeof templateData.titel !== 'string') {
    errors.push({
      field: 'titel',
      message: 'Titel muss ein Text sein'
    });
  } else {
    const trimmedTitle = templateData.titel.trim();
    if (trimmedTitle.length < 3) {
      errors.push({
        field: 'titel',
        message: 'Titel muss mindestens 3 Zeichen lang sein'
      });
    } else if (trimmedTitle.length > 100) {
      errors.push({
        field: 'titel',
        message: 'Titel darf maximal 100 Zeichen lang sein'
      });
    }
  }

  // Validate content
  if (!templateData.inhalt) {
    errors.push({
      field: 'inhalt',
      message: 'Inhalt ist erforderlich'
    });
  } else if (!isValidTipTapContent(templateData.inhalt)) {
    errors.push({
      field: 'inhalt',
      message: 'Ungültiger Inhalt'
    });
  } else if (isEmptyTipTapContent(templateData.inhalt)) {
    errors.push({
      field: 'inhalt',
      message: 'Inhalt darf nicht leer sein'
    });
  }

  // Validate category
  if (templateData.kategorie === undefined || templateData.kategorie === null) {
    errors.push({
      field: 'kategorie',
      message: 'Kategorie ist erforderlich'
    });
  } else if (typeof templateData.kategorie !== 'string') {
    errors.push({
      field: 'kategorie',
      message: 'Kategorie muss ein Text sein'
    });
  } else if ((templateData.kategorie as string).length === 0) {
    errors.push({
      field: 'kategorie',
      message: 'Kategorie ist erforderlich'
    });
  } else if (!TEMPLATE_CATEGORIES.includes(templateData.kategorie)) {
    errors.push({
      field: 'kategorie',
      message: 'Ungültige Kategorie'
    });
  }

  // Validate context requirements (optional)
  if (templateData.kontext_anforderungen !== undefined && templateData.kontext_anforderungen !== null) {
    if (!Array.isArray(templateData.kontext_anforderungen)) {
      errors.push({
        field: 'kontext_anforderungen',
        message: 'Kontext-Anforderungen müssen ein Array sein'
      });
    } else {
      templateData.kontext_anforderungen.forEach((requirement, index) => {
        if (typeof requirement !== 'string') {
          errors.push({
            field: 'kontext_anforderungen',
            message: `Kontext-Anforderung ${index + 1} muss ein String sein`
          });
        }
      });
    }
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Check if TipTap content is valid JSON
 */
function isValidTipTapContent(content: JSONContent): boolean {
  try {
    if (typeof content !== 'object' || content === null || Array.isArray(content)) {
      return false;
    }
    
    // Basic TipTap structure validation
    if (typeof content.type !== 'string' || !content.type) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Check if TipTap content is empty
 */
export function isEmptyTipTapContent(content: JSONContent): boolean {
  if (!content || !Array.isArray(content.content)) {
    return true;
  }

  // Inhalt = Text mit Zeichen, eine Variable oder ein Block, der nicht nur aus leeren Containern besteht
  // (z. B. ein Bedingungsblock oder eine Liste mit leerem Absatz zaehlt nicht als Inhalt).
  const hatInhalt = (node: JSONContent): boolean => {
    if (!node || typeof node !== 'object') return false;
    if (node.type === 'text') return Boolean(typeof node.text === 'string' && node.text.trim().length > 0);
    if (node.type === 'mention') return true;
    if (node.type === 'horizontalRule') return true;
    return Array.isArray(node.content) && node.content.some(hatInhalt);
  };
  const hasContent = content.content.some(hatInhalt);

  return !hasContent;
}

/**
 * Sanitize template data before saving
 */
export function sanitizeTemplateData(templateData: TemplatePayload): TemplatePayload {
  return {
    titel: templateData.titel.trim(),
    inhalt: templateData.inhalt,
    kategorie: templateData.kategorie,
    kontext_anforderungen: templateData.kontext_anforderungen || []
  };
}

/**
 * Extract text content from TipTap JSON for search/preview
 */
export function extractTextFromTipTap(content: JSONContent): string {
  if (!content || !content.content) {
    return '';
  }

  let text = '';
  
  function extractFromNode(node: any): void {
    if (node.type === 'text') {
      text += node.text || '';
    } else if (node.content) {
      node.content.forEach(extractFromNode);
    }
    
    // Add space after block elements
    if (node.type === 'paragraph' || node.type === 'heading') {
      text += ' ';
    }
  }

  content.content.forEach(extractFromNode);
  
  return text.trim();
}

/**
 * Get template preview text (truncated)
 */
export function getTemplatePreview(content: JSONContent, maxLength: number = 150): string {
  const text = extractTextFromTipTap(content);
  
  if (text.length <= maxLength) {
    return text;
  }
  
  return text.substring(0, maxLength).trim() + '...';
}

/**
 * Validate mention variables in template content.
 * Without a category every known variable is accepted; with one, only the variables that category offers
 * (the Abrechnung and Vorauszahlung variables belong to Betriebskostenabrechnung templates).
 */
export function validateMentionVariables(content: JSONContent, category?: string | null): ValidationResult {
  const errors: ValidationError[] = [];
  // Gültige IDs ergeben sich aus der Variablen-Registry, nicht aus einer zweiten Liste.
  const validMentionIds = new Set(
    (category === undefined ? MENTION_VARIABLES : getMentionVariablesForTemplateCategory(category)).map(variable => variable.id)
  );

  function validateNode(node: any): void {
    if (node.type === 'mention' && node.attrs?.id) {
      if (!validMentionIds.has(node.attrs.id)) {
        errors.push({
          field: 'inhalt',
          message: `Ungültige Mention-Variable: ${node.attrs.id}`
        });
      }
    }
    
    if (node.content) {
      node.content.forEach(validateNode);
    }
  }

  if (content.content) {
    content.content.forEach(validateNode);
  }

  return {
    isValid: errors.length === 0,
    errors
  };
}

/**
 * Bedingungsblöcke prüfen: unbekannte Variable, fehlender Operator oder fehlender Vergleichswert.
 * Nur Variablen, die beim Versand aufgelöst werden (sonst fällt der Block stillschweigend immer weg).
 * Getrennt von validateMentionVariables, damit die Oberfläche die Meldungen mit eigenem Titel zeigt.
 */
export function validateBedingungen(content: JSONContent, category?: string | null): ValidationResult {
  const gueltig = new Set(getBedingungVariablesForTemplateCategory(category).map(variable => variable.id));
  const errors: ValidationError[] = pruefeBedingungen(content, gueltig).map(message => ({
    field: 'inhalt',
    message
  }));
  return {
    isValid: errors.length === 0,
    errors
  };
}
