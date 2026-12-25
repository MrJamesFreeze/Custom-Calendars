import { type App, Modal, Setting } from "obsidian";

/** Confirmation of an action: two buttons, "Cancel" changes nothing. For an irreversible action (`destructive`) the confirm button is red. */
export class ConfirmModal extends Modal {
  constructor(
    app: App,
    private readonly title: string,
    private readonly message: string,
    private readonly confirmLabel: string,
    private readonly onConfirm: () => void,
    private readonly destructive = true,
  ) {
    super(app);
  }

  override onOpen(): void {
    this.setTitle(this.title);
    this.contentEl.createEl("p", { text: this.message });
    new Setting(this.contentEl)
      .addButton((button) => button.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((button) => {
        button.setButtonText(this.confirmLabel).onClick(() => {
          this.close();
          this.onConfirm();
        });
        if (this.destructive) button.setDestructive();
        else button.setCta();
      });
  }

  override onClose(): void {
    this.contentEl.empty();
  }
}
