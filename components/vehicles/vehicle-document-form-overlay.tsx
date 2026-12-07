"use client";

import type { Vehicle, VehicleDocument } from "@/lib/types";
import { FormOverlay } from "@/components/common/form-overlay";
import { VehicleDocumentForm } from "@/components/vehicles/vehicle-document-form";

type VehicleDocumentFormOverlayProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  vehicle: Vehicle;
  document?: VehicleDocument;
  onSave: (document: VehicleDocument) => void;
};

const FORM_ID = "vehicle-document-form";

export function VehicleDocumentFormOverlay({ open, onOpenChange, vehicle, document, onSave }: VehicleDocumentFormOverlayProps) {
  return (
    <FormOverlay
      open={open && Boolean(document)}
      onOpenChange={onOpenChange}
      title="Document details"
      description="Set the type and validity so renewals show up on time."
      formId={FORM_ID}
      submitLabel="Save changes"
    >
      {document && <VehicleDocumentForm key={document.id} id={FORM_ID} vehicle={vehicle} document={document} onSave={onSave} />}
    </FormOverlay>
  );
}
