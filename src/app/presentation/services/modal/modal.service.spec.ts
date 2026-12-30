import {
  Component,
  model,
  OnDestroy,
  output,
  signal,
  viewChild,
  ViewContainerRef,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { NavigationStart, Router } from '@angular/router';
import { Subject } from 'rxjs';

import { ModalService } from './modal.service';
import {
  ModalAlreadyOpenError,
  ModalEvent,
  ModalForm,
  ModalHandle,
  ModalHost,
} from './modal.types';

@Component({
  selector: 'app-test-form',
  template: '',
})
class TestFormComponent extends ModalForm<{ label: string }, string> implements OnDestroy {
  readonly label = model.required<string>();
  readonly saved = output<string>();
  destroyed = false;

  constructor() {
    super();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  setInputs(inputs: { label: string }): void {
    this.label.set(inputs.label);
  }
}

@Component({
  selector: 'app-test-host',
  template: `
    @if (slotVisible()) {
      <ng-template #slot></ng-template>
    }
  `,
})
class HostComponent implements ModalHost {
  private readonly container = viewChild('slot', { read: ViewContainerRef });

  readonly slotVisible = signal(true);

  getContentContainer(): ViewContainerRef | null {
    return this.container() ?? null;
  }
}

describe('ModalService', () => {
  let service: ModalService;
  let routerEvents: Subject<NavigationStart>;
  let hostFixture: ReturnType<typeof TestBed.createComponent<HostComponent>>;

  beforeEach(() => {
    routerEvents = new Subject<NavigationStart>();

    TestBed.configureTestingModule({
      providers: [
        ModalService,
        { provide: Router, useValue: { events: routerEvents.asObservable() } },
      ],
    });

    service = TestBed.inject(ModalService);

    hostFixture = TestBed.createComponent(HostComponent);
    hostFixture.detectChanges();
    service.registerHost(hostFixture.componentInstance);
  });

  function renderedForms(): TestFormComponent[] {
    hostFixture.detectChanges();
    return hostFixture.debugElement
      .queryAll(By.directive(TestFormComponent))
      .map((debugElement) => debugElement.componentInstance as TestFormComponent);
  }

  function renderedForm(): TestFormComponent {
    const forms = renderedForms();
    expect(forms).toHaveLength(1);
    return forms[0];
  }

  function openForm(
    loading = false,
    inputs: { label: string } | (() => { label: string }) = { label: 'test' },
  ): ModalHandle<string> {
    return service.open(TestFormComponent, inputs, { loading });
  }

  function collect<R>(handle: ModalHandle<R>): {
    events: ModalEvent<R>[];
    completed: () => boolean;
  } {
    const events: ModalEvent<R>[] = [];
    let completed = false;
    handle.events.subscribe({
      next: (event) => events.push(event),
      complete: () => (completed = true),
    });
    return { events, completed: () => completed };
  }

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('host registration', () => {
    it('should apply the provided inputs to the created form', () => {
      openForm();

      expect(renderedForm().label()).toBe('test');
    });

    it('should create the form content only while a host is registered', () => {
      service.unregisterHost();
      openForm();
      hostFixture.detectChanges();

      expect(hostFixture.debugElement.query(By.directive(TestFormComponent))).toBeNull();

      service.registerHost(hostFixture.componentInstance);
      renderedForm();
      expect(service.kind()).toBe('form');
    });

    it('should close the open dialog when the host unregisters', () => {
      const handle = openForm();
      const { events, completed } = collect(handle);
      renderedForm();

      service.unregisterHost();

      expect(service.kind()).toBe('none');
      expect(events).toEqual([{ type: 'cancelled' }]);
      expect(completed()).toBe(true);
    });

    it('should allow a new dialog after the host was unregistered and registered again', () => {
      openForm();
      service.unregisterHost();
      service.registerHost(hostFixture.componentInstance);

      expect(() => openForm()).not.toThrow();
      expect(service.kind()).toBe('form');
    });
  });

  describe('form content', () => {
    it('should not create the form until the host content slot is rendered', () => {
      hostFixture.componentInstance.slotVisible.set(false);
      hostFixture.detectChanges();

      openForm();
      expect(renderedForms()).toEqual([]);

      hostFixture.componentInstance.slotVisible.set(true);
      hostFixture.detectChanges();
      // The host reports the rendered slot; the service cannot poll for it.
      expect(renderedForms()).toEqual([]);

      service.contentRendered();
      expect(renderedForms()).toHaveLength(1);
    });

    it('should create the content only once when contentRendered is called repeatedly', () => {
      hostFixture.componentInstance.slotVisible.set(false);
      hostFixture.detectChanges();
      openForm();

      hostFixture.componentInstance.slotVisible.set(true);
      hostFixture.detectChanges();
      service.contentRendered();
      service.contentRendered();
      service.contentRendered();

      expect(renderedForms()).toHaveLength(1);
    });

    it('should resolve an inputs factory only when the form is created', () => {
      hostFixture.componentInstance.slotVisible.set(false);
      hostFixture.detectChanges();
      const factory = jest.fn(() => ({ label: 'lazy' }));

      openForm(false, factory);
      expect(factory).not.toHaveBeenCalled();

      hostFixture.componentInstance.slotVisible.set(true);
      hostFixture.detectChanges();
      service.contentRendered();

      expect(factory).toHaveBeenCalledTimes(1);
      expect(renderedForm().label()).toBe('lazy');
    });

    it('should not resolve a pending inputs factory when the dialog closes first', () => {
      hostFixture.componentInstance.slotVisible.set(false);
      hostFixture.detectChanges();
      const factory = jest.fn(() => ({ label: 'never' }));
      const handle = openForm(false, factory);

      handle.cancel();
      hostFixture.componentInstance.slotVisible.set(true);
      hostFixture.detectChanges();
      service.contentRendered();

      expect(factory).not.toHaveBeenCalled();
      expect(renderedForms()).toEqual([]);
    });

    it('should render an inputs failure inline instead of leaving a broken form', () => {
      const failure = new Error('inputs exploded');
      const handle = openForm(false, () => {
        throw failure;
      });
      const { events } = collect(handle);

      expect(service.kind()).toBe('form');
      expect(service.errors()).toEqual([failure]);
      expect(renderedForms()).toEqual([]);
      expect(events).toEqual([]);
    });

    it('should destroy the created form when the dialog closes', () => {
      const handle = openForm();
      const form = renderedForm();

      handle.succeed();

      expect(form.destroyed).toBe(true);
      expect(renderedForms()).toEqual([]);
    });

    it('should not stack content when a dialog is closed and reopened before change detection', () => {
      const first = openForm(false, { label: 'first' });
      const firstForm = renderedForm();

      first.succeed();
      service.open(TestFormComponent, { label: 'second' });

      const forms = renderedForms();
      expect(forms).toHaveLength(1);
      expect(forms[0].label()).toBe('second');
      expect(firstForm.destroyed).toBe(true);
    });
  });

  describe('event lifecycle', () => {
    it('should render the form and emit nothing until the form is saved', () => {
      const handle = openForm();
      const { events } = collect(handle);
      expect(service.kind()).toBe('form');

      expect(events).toEqual([]);

      renderedForm().saved.emit('payload');
      expect(events).toEqual([{ type: 'saved', payload: 'payload' }]);
    });

    it('should keep the dialog open until the caller settles after a save', () => {
      const handle = openForm();
      const { events, completed } = collect(handle);

      renderedForm().saved.emit('payload');
      expect(events).toEqual([{ type: 'saved', payload: 'payload' }]);
      expect(service.kind()).toBe('form');
      expect(completed()).toBe(false);

      handle.succeed();
      expect(service.kind()).toBe('none');
      expect(completed()).toBe(true);
    });

    it('should ignore a save from the form while the dialog is loading', () => {
      const handle = openForm();
      const { events } = collect(handle);
      const form = renderedForm();

      handle.setLoading(true);
      form.saved.emit('payload');

      expect(events).toEqual([]);
      expect(service.kind()).toBe('form');
    });

    it('should emit cancelled and close on cancel()', () => {
      const handle = openForm();
      const { events, completed } = collect(handle);

      handle.cancel();
      expect(events).toEqual([{ type: 'cancelled' }]);
      expect(completed()).toBe(true);
      expect(service.kind()).toBe('none');
    });

    it('should emit cancelled and close on backdrop close', () => {
      const handle = openForm();
      const { events } = collect(handle);

      service.close();
      expect(events).toEqual([{ type: 'cancelled' }]);
      expect(service.kind()).toBe('none');
    });

    it('should emit cancelled and close when navigation starts', () => {
      const handle = openForm();
      const { events } = collect(handle);

      routerEvents.next(new NavigationStart(1, '/elsewhere'));
      expect(events).toEqual([{ type: 'cancelled' }]);
      expect(service.kind()).toBe('none');
    });

    it('should let a cancelled handler open the next dialog', () => {
      const first = openForm(false, { label: 'first' });
      first.events.subscribe((event) => {
        if (event.type === 'cancelled') {
          service.open(TestFormComponent, { label: 'second' });
        }
      });

      expect(() => service.close()).not.toThrow();
      expect(service.kind()).toBe('form');
      expect(renderedForm().label()).toBe('second');
    });

    it('should do nothing when close() is called with no dialog open', () => {
      expect(() => service.close()).not.toThrow();
      expect(service.kind()).toBe('none');
    });

    it('should do nothing when navigation starts with no dialog open', () => {
      expect(() => routerEvents.next(new NavigationStart(1, '/elsewhere'))).not.toThrow();
      expect(service.kind()).toBe('none');
    });
  });

  describe('fail', () => {
    it('should keep the dialog open, expose the error and mark it as handled', () => {
      const handle = openForm();
      const error = new Error('save failed');

      handle.fail(error);

      expect(service.kind()).toBe('form');
      expect(service.errors()).toContain(error);
      expect((error as { handled?: boolean }).handled).toBe(true);
      expect(service.isLoading()).toBe(false);
    });

    it('should mark a plain error as handled too', () => {
      const handle = openForm();
      const error = new Error('plain failure');

      handle.fail(error);

      expect((error as { handled?: boolean }).handled).toBe(true);
    });

    it('should not emit an event on failure', () => {
      const handle = openForm();
      const { events } = collect(handle);

      handle.fail(new Error('save failed'));
      expect(events).toEqual([]);
    });

    it('should remove an error when it is dismissed', () => {
      const handle = openForm();
      const error = new Error('save failed');

      handle.fail(error);
      service.dismissError(error);

      expect(service.errors()).not.toContain(error);
      expect(service.errors()).toHaveLength(0);
    });

    it('should keep multiple errors and dismiss them individually', () => {
      const handle = openForm();
      const first = new Error('first');
      const second = new Error('second');

      handle.fail(first);
      handle.fail(second);
      expect(service.errors()).toEqual([first, second]);

      service.dismissError(first);
      expect(service.errors()).toEqual([second]);
    });

    it('should ignore dismissing an unknown error', () => {
      const handle = openForm();
      const error = new Error('save failed');
      handle.fail(error);

      service.dismissError(new Error('not shown'));

      expect(service.errors()).toEqual([error]);
    });

    it('should clear the inline errors when the dialog enters the loading state', () => {
      const handle = openForm();
      handle.fail(new Error('save failed'));

      handle.setLoading(true);

      expect(service.errors()).toHaveLength(0);
    });

    it('should clear the inline errors when the form is submitted again', () => {
      const handle = openForm();
      const { events } = collect(handle);
      const form = renderedForm();

      form.saved.emit('first');
      handle.fail(new Error('save failed'));
      expect(service.errors()).toHaveLength(1);

      form.saved.emit('second');
      expect(events).toEqual([
        { type: 'saved', payload: 'first' },
        { type: 'saved', payload: 'second' },
      ]);
      expect(service.errors()).toHaveLength(0);
    });
  });

  describe('one dialog at a time', () => {
    it('should throw when opening a second form while one is open', () => {
      openForm();

      expect(() => openForm()).toThrow(ModalAlreadyOpenError);
    });

    it('should throw when opening a confirmation while a form is open', () => {
      openForm();

      expect(() => service.confirm({ prompt: 'Delete?' })).toThrow(ModalAlreadyOpenError);
    });

    it('should describe the one-at-a-time rule on the error', () => {
      openForm();

      try {
        openForm();
        fail('expected open() to throw');
      } catch (error) {
        expect(error).toBeInstanceOf(ModalAlreadyOpenError);
        expect((error as ModalAlreadyOpenError).name).toBe('ModalAlreadyOpenError');
        expect((error as ModalAlreadyOpenError).message).toContain('already open');
      }
    });
  });

  describe('settling', () => {
    it('should treat a double settle as a no-op without emitting cancelled', () => {
      const handle = openForm();
      const { events, completed } = collect(handle);

      handle.succeed();
      handle.succeed();

      expect(service.kind()).toBe('none');
      expect(completed()).toBe(true);
      expect(events).toEqual([]);
    });

    it('should not let a stale handle settle a newer dialog', () => {
      const stale = openForm();
      stale.cancel();

      const current = openForm();
      const { events } = collect(current);
      expect(service.kind()).toBe('form');

      stale.succeed();
      stale.cancel();
      stale.fail(new Error('ignored'));
      expect(service.kind()).toBe('form');
      expect(service.errors()).toHaveLength(0);
      expect(events).toEqual([]);

      current.succeed();
      expect(service.kind()).toBe('none');
    });

    it('should clear the prompt and errors between dialogs', () => {
      const first = service.confirm({ prompt: 'Delete series?' });
      first.fail(new Error('delete failed'));
      first.succeed();

      service.confirm({ prompt: 'Delete volume?' });

      expect(service.errors()).toHaveLength(0);
      expect(service.prompt()).toBe('Delete volume?');

      service.close();
      expect(service.prompt()).toBe('');
    });
  });

  describe('loading state', () => {
    it('should start in loading when requested', () => {
      openForm(true);
      expect(service.isLoading()).toBe(true);
    });

    it('should expose setLoading to the host', () => {
      const handle = openForm();
      expect(service.isLoading()).toBe(false);

      handle.setLoading(true);
      expect(service.isLoading()).toBe(true);

      handle.setLoading(false);
      expect(service.isLoading()).toBe(false);
    });

    it('should ignore setLoading from a stale handle', () => {
      const stale = openForm();
      stale.cancel();

      openForm();
      expect(service.isLoading()).toBe(false);

      stale.setLoading(true);
      expect(service.isLoading()).toBe(false);
    });
  });

  describe('confirm', () => {
    it('should render the prompt and emit saved true on accept while keeping it open', () => {
      const handle = service.confirm({ prompt: 'Delete series?' });
      const { events } = collect(handle);

      expect(service.kind()).toBe('confirm');
      expect(service.prompt()).toBe('Delete series?');

      service.accept();
      expect(events).toEqual([{ type: 'saved', payload: true }]);
      expect(service.kind()).toBe('confirm');

      handle.succeed();
      expect(service.kind()).toBe('none');
    });

    it('should start in loading when requested', () => {
      service.confirm({ prompt: 'Delete series?', loading: true });

      expect(service.isLoading()).toBe(true);
    });

    it('should ignore an accept while the prompt is loading', () => {
      const handle = service.confirm({ prompt: 'Delete series?' });
      const { events } = collect(handle);

      handle.setLoading(true);
      service.accept();

      expect(events).toEqual([]);
    });

    it('should ignore an accept when no dialog is open', () => {
      expect(() => service.accept()).not.toThrow();
      expect(service.kind()).toBe('none');
    });

    it('should ignore an accept while a form dialog is open', () => {
      const handle = openForm();
      const { events } = collect(handle);

      service.accept();

      expect(events).toEqual([]);
      expect(service.kind()).toBe('form');
    });

    it('should emit cancelled and close on cancel', () => {
      const handle = service.confirm({ prompt: 'Delete series?' });
      const { events } = collect(handle);

      handle.cancel();
      expect(events).toEqual([{ type: 'cancelled' }]);
      expect(service.kind()).toBe('none');
    });

    it('should not create form content for a confirmation prompt', () => {
      service.confirm({ prompt: 'Delete series?' });

      expect(renderedForms()).toEqual([]);
    });
  });
});
