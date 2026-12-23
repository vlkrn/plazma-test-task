import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogTitle,
} from '@angular/material/dialog';

/** Закрывается со значением `true`, только если покупатель подтвердил отмену. */
@Component({
  selector: 'app-cancel-dialog',
  imports: [MatButton, MatDialogActions, MatDialogClose, MatDialogContent, MatDialogTitle],
  template: `
    <h2 mat-dialog-title>Отменить заявку №{{ number }}?</h2>
    <mat-dialog-content>
      Мы остановим работу по заявке, а счёт станет недействительным. Возобновить её в кабинете не
      получится.
    </mat-dialog-content>
    <mat-dialog-actions class="actions">
      <button matButton="outlined" type="button" [mat-dialog-close]="false">Не отменять</button>
      <button matButton="filled" class="confirm" type="button" [mat-dialog-close]="true">
        Отменить заявку
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .actions {
      flex-wrap: wrap;
      gap: var(--space-2);
    }

    .actions button {
      flex: 1 1 11rem;
      margin: 0;
    }

    .confirm {
      --mat-button-filled-container-color: var(--color-danger);
    }
  `,
})
export class CancelDialog {
  protected readonly number = inject<string>(MAT_DIALOG_DATA);
}
