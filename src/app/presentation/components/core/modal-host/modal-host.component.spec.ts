import { Component, model, OnDestroy, output } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NavigationStart, Router } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { Subject } from 'rxjs';

import { ModalService } from '../../../services/modal/modal.service';
import { ModalEvent, ModalForm } from '../../../services/modal/modal.types';
import { ConfirmationPromptComponent } from '../confirmation-prompt/confirmation-prompt.component';
import { ModalDialogComponent } from '../modal-dialog/modal-dialog.component';
import { ModalHostComponent } from './modal-host.component';

@Component({
  selector: 'app-host-test-form',
  template: '<span class="test-form">{{ label() }}</span>',
})
class HostTestFormComponent extends ModalForm<{ label: string }, string> implements OnDestroy {
  readonly label = model.required<string>();
  readonly saved = output<string>();
  destroyed = false;

  constructor() {
    super();
  }

  setInputs(inputs: { label: string }): void {
    this.label.set(inputs.label);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }
}

describe('ModalHostComponent', () => {
  let service: ModalService;
  let routerEvents: Subject<NavigationStart>;
  let fixture: ReturnType<typeof TestBed.createComponent<ModalHostComponent>>;

  beforeEach(() => {
    routerEvents = new Subject<NavigationStart>();

    TestBed.configureTestingModule({
      imports: [ModalHostComponent],
      providers: [
        { provide: Router, useValue: { events: routerEvents.asObservable() } },
        provideTranslateService(),
      ],
    });

    service = TestBed.inject(ModalService);
    fixture = TestBed.createComponent(ModalHostComponent);
    fixture.detectChanges();
  });

  function forms(): HostTestFormComponent[] {
    fixture.detectChanges();
    return fixture.debugElement
      .queryAll(By.directive(HostTestFormComponent))
      .map((debugElement) => debugElement.componentInstance as HostTestFormComponent);
  }

  function root(): HTMLElement {
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function prompt(): HTMLElement {
    fixture.detectChanges();
    const debugElement = fixture.debugElement.query(By.directive(ConfirmationPromptComponent));
    return debugElement.nativeElement as HTMLElement;
  }

  it('should create the form only after the initial loading state clears, with fresh inputs', () => {
    let inputs = { label: 'stale' };
    const handle = service.open(HostTestFormComponent, () => inputs, { loading: true });

    fixture.detectChanges();
    expect(forms()).toHaveLength(0);
    expect(root().querySelector('.loading-spinner')).not.toBeNull();

    inputs = { label: 'fresh' };
    handle.setLoading(false);

    expect(forms()).toHaveLength(1);
    expect(forms()[0].label()).toBe('fresh');
  });

  it('should keep the created form instance alive across loading toggles', () => {
    const handle = service.open(HostTestFormComponent, { label: 'test' });
    const form = forms()[0];

    handle.setLoading(true);
    expect(forms()).toHaveLength(0);

    handle.setLoading(false);
    const restored = forms();
    expect(restored).toHaveLength(1);
    expect(restored[0]).toBe(form);
    expect(form.destroyed).toBe(false);
  });

  it('should destroy the form content when the dialog closes', () => {
    const handle = service.open(HostTestFormComponent, { label: 'test' });
    const form = forms()[0];

    handle.succeed();

    expect(form.destroyed).toBe(true);
    expect(forms()).toHaveLength(0);
    expect(root().querySelector('.modal[open]')).toBeNull();
  });

  it('should not stack form content when a dialog is closed and reopened in the same tick', () => {
    const first = service.open(HostTestFormComponent, { label: 'first' });
    forms();

    first.succeed();
    service.open(HostTestFormComponent, { label: 'second' });

    const rendered = forms();
    expect(rendered).toHaveLength(1);
    expect(rendered[0].label()).toBe('second');
  });

  it('should render inline errors for a confirmation prompt', () => {
    const handle = service.confirm({ prompt: 'Delete series?' });
    const error = new Error('delete failed');

    handle.fail(error);

    expect(prompt().textContent).toContain('delete failed');
    expect(prompt().querySelector('.alert-error')).not.toBeNull();
  });

  it('should remove a confirmation error when the host dismisses it', () => {
    const handle = service.confirm({ prompt: 'Delete series?' });
    const error = new Error('delete failed');
    handle.fail(error);
    fixture.detectChanges();

    prompt().querySelector<HTMLButtonElement>('.alert-error button')?.click();

    expect(service.errors()).toHaveLength(0);
    expect(prompt().querySelector('.alert-error')).toBeNull();
  });

  it('should replace the prompt content with a spinner and disable the backdrop while loading', () => {
    const handle = service.confirm({ prompt: 'Delete series?' });
    fixture.detectChanges();
    expect(prompt().querySelectorAll<HTMLButtonElement>('.modal-box button')).toHaveLength(2);

    handle.setLoading(true);

    expect(prompt().querySelectorAll<HTMLButtonElement>('.modal-box button')).toHaveLength(0);
    expect(prompt().querySelector('.loading-spinner')).not.toBeNull();

    const backdrop = fixture.debugElement.queryAll(By.css('form.modal-backdrop button'))[1];
    expect((backdrop.nativeElement as HTMLButtonElement).disabled).toBe(true);
  });

  it('should emit saved true when the prompt is accepted', () => {
    const handle = service.confirm({ prompt: 'Delete series?' });
    const events: ModalEvent<boolean>[] = [];
    handle.events.subscribe((event) => events.push(event));

    prompt().querySelectorAll<HTMLButtonElement>('.modal-box button')[0].click();

    expect(events).toEqual([{ type: 'saved', payload: true }]);
    expect(service.kind()).toBe('confirm');
  });

  it('should cancel the dialog when the backdrop is clicked', () => {
    const handle = service.open(HostTestFormComponent, { label: 'test' });
    const events: ModalEvent<string>[] = [];
    handle.events.subscribe((event) => events.push(event));
    fixture.detectChanges();

    // The backdrop is a submit button inside a `<form method="dialog">`, so the
    // listener is triggered directly (jsdom does not implement requestSubmit).
    const backdrop = fixture.debugElement.queryAll(By.css('form.modal-backdrop button'))[0];
    backdrop.triggerEventHandler('click');

    expect(events).toEqual([{ type: 'cancelled' }]);
    expect(service.kind()).toBe('none');
  });

  it('should close the dialog when navigation starts', () => {
    const handle = service.confirm({ prompt: 'Delete series?' });
    const events: ModalEvent<boolean>[] = [];
    handle.events.subscribe((event) => events.push(event));

    routerEvents.next(new NavigationStart(1, '/elsewhere'));

    expect(events).toEqual([{ type: 'cancelled' }]);
    expect(service.kind()).toBe('none');
  });

  it('should render both dialogs in the host shell', () => {
    expect(fixture.debugElement.queryAll(By.directive(ModalDialogComponent))).toHaveLength(2);
    expect(fixture.debugElement.queryAll(By.directive(ConfirmationPromptComponent))).toHaveLength(
      1,
    );
  });

  it('should not create form content for a confirmation prompt', () => {
    service.confirm({ prompt: 'Delete series?' });

    expect(forms()).toHaveLength(0);
  });
});
