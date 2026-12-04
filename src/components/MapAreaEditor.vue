<template>
    <ContextMenu ref="menuRef" :model="menuItems" :appendTo="menuContainer" />
    <Dialog v-model:visible="showRename" modal :header="textTitles[textMode]" :appendTo="menuContainer" class="w-20rem">
        <Form :resolver="resolver" :initialValues="{ name: textInitial }" class="flex flex-column gap-3" @submit="applyText">
            <FormField name="name" v-slot="$field" class="flex flex-column gap-2">
                <FloatLabel variant="in">
                    <InputText id="area_name" v-model="$field.value" autocomplete="off" maxlength="60" fluid />
                    <label for="area_name">{{ textMode === 'area' && !(draft && isFreeLabel(draft)) ? 'Nome da área' : 'Texto do rótulo' }}</label>
                </FloatLabel>
                <Message v-if="$field.invalid" severity="error" size="small" variant="simple">{{ $field.error.message }}</Message>
            </FormField>
            <Button type="submit" label="Aplicar" />
        </Form>
    </Dialog>
    <Dialog v-model:visible="showColor" header="Cor da área" :appendTo="menuContainer" class="w-22rem" position="bottom">
        <ColorField v-if="draft" :modelValue="draft.color" label="Cor" :appendTo="menuContainer" @update:modelValue="setColor" />
    </Dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import L from 'leaflet';
import Button from 'primevue/button';
import ContextMenu from 'primevue/contextmenu';
import Dialog from 'primevue/dialog';
import FloatLabel from 'primevue/floatlabel';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { Form, FormField, type FormSubmitEvent } from '@primevue/forms';
import { zodResolver } from '@primevue/forms/resolvers/zod';
import { useConfirm } from 'primevue/useconfirm';
import { useToast } from 'primevue/usetoast';
import { z } from 'zod';
import { AREA_COLORS, MapAreaService, NEW_AREA, isFreeLabel, isNewArea, type IMapArea } from '@/services/mapArea';
import ColorField from '@/components/color/ColorField.vue';
import { drawArea, isInside, labelElement, labelPosition, snapPoint, straightPoint, type Guide } from '@/functions/mapAreas';

/**
 * Áreas e rótulos soltos do mapa tático: desenha a lista no grupo recebido e, no modo edição, permite criar, ajustar pontos,
 * salvar, renomear e excluir. As alterações só são salvas no "Salvar" do botão direito ou ao sair do modo.
 */
const props = defineProps<{ map: L.Map; group: L.LayerGroup; editing: boolean; guides?: Guide[] }>();
const areas = defineModel<IMapArea[]>('areas', { required: true });

const confirm = useConfirm();
const toast = useToast();

/** Alterações ainda não salvas, por id (área nova usa um id provisório). Só vão ao banco no "Salvar" ou ao sair da edição. */
const pending = new Map<string, IMapArea>();
const draft = ref<IMapArea | null>(null);
/** Ponto ou rótulo selecionado na área em edição. */
const selected = ref<{ type: 'point' | 'label'; index: number } | null>(null);
const showColor = ref(false);
const textMode = ref<'area' | 'label' | 'newLabel' | 'freeLabel'>('area');
const textInitial = ref('');
const textTitles = { area: 'Renomear área', label: 'Renomear rótulo', newLabel: 'Novo rótulo', freeLabel: 'Novo rótulo' };
const target = ref<IMapArea | null>(null);
const showRename = ref(false);
const menuRef = ref<InstanceType<typeof ContextMenu> | null>(null);
const menuContainer = ref<HTMLElement | string>('body');
const handles = L.layerGroup();
let preview: L.LayerGroup | null = null;

const resolver = zodResolver(z.object({ name: z.string().trim().min(1, { error: 'Informe o nome da área.' }).max(60) }));

const fail = (detail: string, error: unknown) => {
    console.error(detail, error);
    toast.add({ severity: 'error', summary: 'Mapa tático', detail, life: 5000 });
};

const dot = (className: string) => L.divIcon({ html: `<div class="area-handle ${className}"></div>`, className: '', iconSize: [14, 14], iconAnchor: [7, 7] });
/** Sem foco: o Leaflet centralizaria o mapa (e o navegador rolaria a página) ao clicar no ponto. */
const still = { draggable: true, keyboard: false, autoPanOnFocus: false };
const round = (position: L.LatLng): [number, number] => [Number(position.lat.toFixed(8)), Number(position.lng.toFixed(8))];
const copy = (area: IMapArea): IMapArea => structuredClone({ ...area, points: area.points.map((point) => [...point] as [number, number]), labels: area.labels.map((label) => ({ text: label.text, at: label.at && [...label.at] as [number, number] })) });

/** O que está na tela: as áreas salvas com as alterações pendentes por cima. */
const shown = () => [
    ...areas.value.map((area) => pending.get(area.id) ?? area),
    ...[...pending.values()].filter((area) => isNewArea(area)),
].sort((a, b) => a.z - b.z);

const touch = (area: IMapArea) => { pending.set(area.id, area); };

/** Shift segurado: os lados saem retos. */
let straight = false;
const trackShift = (event: Event) => {
    const { shiftKey, type, target: element } = event as MouseEvent;
    straight = !!shiftKey;
    // o Leaflet ignora arrasto iniciado com Shift (é o zoom por caixa): no marcador, o início não vê a tecla
    if (shiftKey && /down|start/.test(type) && type !== 'keydown' && (element as HTMLElement).closest?.('.area-handle'))
        Object.defineProperty(event, 'shiftKey', { get: () => false });
};
const shiftEvents = ['keydown', 'keyup', 'pointerdown', 'mousedown', 'pointermove', 'mousemove', 'touchstart'];

/**
 * Onde o ponto cai. Com Shift, em linha reta a partir da âncora que ficar mais perto do cursor; sem ele, o ímã atrai para
 * as outras áreas, as guias fixas e a própria área (menos os lados presos ao ponto arrastado).
 */
const snapped = (position: L.LatLng, moving: number | null = null, anchors: ([number, number] | undefined)[] = []): [number, number] => {
    const own = draft.value;
    if (straight) {
        const cursor = round(position);
        const distance = (point: [number, number]) => position.distanceTo(L.latLng(point));
        const [best] = anchors.filter((anchor) => !!anchor)
            .map((anchor) => straightPoint(props.map, anchor!, cursor, props.map.getBearing()))
            .sort((a, b) => distance(a) - distance(b));
        if (best) return round(L.latLng(best));
    }
    const vertices: [number, number][] = [];
    const segments: [[number, number], [number, number]][] = [];
    const add = (ring: [number, number][], closed: boolean, skip: number | null) => ring.forEach((point, index) => {
        const nextIndex = (index + 1) % ring.length;
        if (index !== skip) vertices.push(point);
        if ((closed || nextIndex) && index !== skip && nextIndex !== skip) segments.push([point, ring[nextIndex]!]);
    });
    for (const area of shown()) if (area.id !== own?.id) add(area.points, true, null);
    for (const guide of props.guides ?? []) add(guide, false, null);
    // numa área nova ainda aberta, o último lado não existe
    if (own) add(own.points, !isNewArea(own), moving);
    return round(L.latLng(snapPoint(props.map, round(position), { vertices, segments })));
};

// parar o evento do Leaflet (não o nativo) é o que impede o clique de chegar também ao mapa
const drawPreview = () => {
    preview?.clearLayers();
    const area = draft.value;
    if (!area || !preview) return;
    const closed = area.points.length >= 3;
    const polygon = drawArea(preview, area, { dashArray: '4, 4', weight: 2, interactive: closed, className: 'area-movable' }, false);
    let moved = false;
    // clicar dentro dela não encerra a edição; a nova continua recebendo pontos ali
    polygon.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        if (!moved && isNewArea(area)) addPoint((event as L.LeafletMouseEvent).latlng);
    });
    if (!closed) return;
    polygon.on('contextmenu', (event) => {
        const { originalEvent, latlng } = event as L.LeafletMouseEvent;
        L.DomEvent.stopPropagation(event);
        openMenu(originalEvent, area, latlng);
    });
    // eventos de ponteiro, para mover também no toque
    polygon.getElement()?.addEventListener('pointerdown', (event) => {
        moved = false;
        if ((event as PointerEvent).button === 0) moveArea(event as PointerEvent, area, polygon, () => { moved = true; });
    });
};

/** Arrasta o desenho inteiro: os pontos e os rótulos posicionados andam juntos. */
const moveArea = (start: PointerEvent, area: IMapArea, polygon: L.Polygon, onMove: () => void) => {
    const origin = props.map.mouseEventToLatLng(start);
    const { points, labels } = copy(area);
    let moving = false;
    const move = (event: PointerEvent) => {
        // folga para um clique tremido não virar alteração
        if (!moving && Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) < 4) return;
        moving = true;
        onMove();
        const to = props.map.mouseEventToLatLng(event);
        const shift = ([lat, lng]: [number, number]) => round(L.latLng(lat + to.lat - origin.lat, lng + to.lng - origin.lng));
        points.forEach((point, index) => { area.points[index] = shift(point); });
        labels.forEach((label, index) => { if (label.at) area.labels[index]!.at = shift(label.at); });
        touch(area);
        polygon.setLatLngs(area.points);
        drawHandles();
    };
    const stop = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', stop);
        window.removeEventListener('pointercancel', stop);
        props.map.dragging.enable();
    };
    props.map.dragging.disable();
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
};

const isSelected = (type: 'point' | 'label', index: number) => selected.value?.type === type && selected.value.index === index;

const removeSelected = () => {
    const area = draft.value;
    if (!area || !selected.value) return;
    if (isFreeLabel(area)) return remove(area);
    // sem nenhum ponto o desenho viraria um rótulo solto: o último só sai excluindo a área
    if (selected.value.type === 'point' && area.points.length === 1) return remove(area);
    const list: unknown[] = selected.value.type === 'point' ? area.points : area.labels;
    list.splice(selected.value.index, 1);
    selected.value = null;
    touch(area);
    redraw();
};

/** Em edição, o rótulo solto é sempre um marcador: arrasta para qualquer lugar, clica para selecionar. */
const drawFreeLabel = (area: IMapArea) => {
    const label = area.labels[0];
    if (!label?.at) return;
    const active = draft.value?.id === area.id;
    const html = labelElement(label.text, area.color, `area-label${active ? ' area-handle-selected' : ''}`);
    const pick = () => {
        draft.value = active ? draft.value : copy(area);
        selected.value = { type: 'label', index: 0 };
    };
    const marker = L.marker(label.at, { icon: L.divIcon({ html, className: 'area-label-anchor', iconSize: [0, 0] }), ...still, zIndexOffset: 1000, title: 'Arraste para mover o rótulo' })
        .on('click', () => { pick(); redraw(); })
        .on('dragend', () => {
            pick();
            draft.value!.labels[0]!.at = round(marker.getLatLng());
            touch(draft.value!);
            redraw();
        })
        .on('contextmenu', (event) => {
            const { originalEvent, latlng } = event as L.LeafletMouseEvent;
            L.DomEvent.stop(originalEvent);
            pick();
            openMenu(originalEvent, draft.value!, latlng);
            redraw();
        })
        .addTo(handles);
};

function drawHandles() {
    handles.clearLayers();
    if (props.editing) shown().filter(isFreeLabel).forEach((area) => drawFreeLabel(draft.value?.id === area.id ? draft.value : area));
    const area = draft.value;
    if (!area) return;
    const { points } = area;
    const markers: { type: 'point' | 'label'; index: number; marker: L.Marker }[] = [];
    // só troca a classe: recriar os marcadores durante o arrasto interromperia o gesto
    const pickMarker = (type: 'point' | 'label', index: number) => {
        selected.value = { type, index };
        for (const item of markers) item.marker.getElement()?.firstElementChild?.classList.toggle('area-handle-selected', isSelected(item.type, item.index));
    };
    const onContext = (type: 'point' | 'label', index: number) => (event: L.LeafletEvent) => {
        const { originalEvent, latlng } = event as L.LeafletMouseEvent;
        L.DomEvent.stop(originalEvent);
        pickMarker(type, index);
        openMenu(originalEvent, area, latlng);
    };
    if (points.length >= 3) area.labels.forEach((label, index) => {
        const html = labelElement(label.text, area.color, `area-label${isSelected('label', index) ? ' area-handle-selected' : ''}`);
        const marker = L.marker(labelPosition(area, label), { icon: L.divIcon({ html, className: 'area-label-anchor', iconSize: [0, 0] }), ...still, zIndexOffset: 1000, title: 'Arraste para mover o rótulo dentro da área' })
            .on('click', () => pickMarker('label', index))
            .on('dragstart', () => pickMarker('label', index))
            .on('dragend', () => {
                const position = round(marker.getLatLng());
                // fora do desenho o rótulo volta para onde estava
                if (isInside(position, points)) { label.at = position; touch(area); }
                drawHandles();
            })
            .on('contextmenu', onContext('label', index))
            .addTo(handles);
        markers.push({ type: 'label', index, marker });
    });
    points.forEach((point, index) => {
        const marker = L.marker(point, { icon: dot(isSelected('point', index) ? 'area-handle-vertex area-handle-selected' : 'area-handle-vertex'), ...still, title: 'Arraste para ajustar (Shift: linha reta); clique para selecionar (Del exclui)' })
            .on('click', () => pickMarker('point', index))
            .on('dragstart', () => pickMarker('point', index))
            .on('drag', () => {
                points[index] = snapped(marker.getLatLng(), index, [points[(index + points.length - 1) % points.length], points[(index + 1) % points.length]]);
                touch(area);
                drawPreview();
            })
            .on('dragend', drawHandles)
            .on('contextmenu', onContext('point', index))
            .addTo(handles);
        markers.push({ type: 'point', index, marker });
        if (points.length < 3) return;
        // ponto do meio de cada lado: arrastar cria um vértice novo ali
        const next = points[(index + 1) % points.length]!;
        L.marker([(point[0] + next[0]) / 2, (point[1] + next[1]) / 2], { icon: dot('area-handle-middle'), ...still, title: 'Arraste para criar um ponto' })
            .on('dragend', (event) => {
                const position = snapped((event.target as L.Marker).getLatLng(), null, [point, next]);
                points.splice(index + 1, 0, position);
                selected.value = { type: 'point', index: index + 1 };
                touch(area);
                redraw();
            })
            .addTo(handles);
    });
}

function redraw() {
    props.group.clearLayers();
    preview = L.layerGroup().addTo(props.group);
    for (const area of shown()) {
        if (area.id === draft.value?.id || (props.editing && isFreeLabel(area))) continue;
        drawArea(props.group, area, { interactive: props.editing })
            .on('click', (event) => {
                if (!props.editing) return;
                L.DomEvent.stopPropagation(event);
                // com um desenho novo em andamento, clicar sobre outra área põe um ponto por cima dela
                if (drawingNew()) addPoint(event.latlng);
                else edit(area);
            })
            .on('contextmenu', (event) => {
                if (!props.editing) return;
                L.DomEvent.stopPropagation(event);
                openMenu(event.originalEvent, area, event.latlng);
            });
    }
    drawPreview();
    drawHandles();
}

const select = (area: IMapArea | null) => {
    draft.value = area;
    selected.value = null;
    redraw();
};

const edit = (area: IMapArea) => select(copy(area));

const forget = (id: string) => {
    pending.delete(id);
    if (draft.value?.id === id) { draft.value = null; selected.value = null; showColor.value = false; }
};

const persist = async (area: IMapArea): Promise<boolean> => {
    if (!isFreeLabel(area) && area.points.length < 3) {
        toast.add({ severity: 'warn', summary: 'Mapa tático', detail: `"${area.name}" precisa de pelo menos 3 pontos.`, life: 4000 });
        return false;
    }
    try {
        const saved = await MapAreaService.save(area);
        forget(area.id);
        areas.value = isNewArea(area) ? [...areas.value, saved] : areas.value.map((item) => (item.id === area.id ? saved : item));
        toast.add({ severity: 'success', summary: 'Mapa tático', detail: `Área "${saved.name}" salva.`, life: 3000 });
        return true;
    } catch (error) {
        fail(`Não foi possível salvar a área "${area.name}".`, error);
        return false;
    }
};

const save = async (area: IMapArea) => {
    await persist(area);
    redraw();
};

/** Ao sair da edição: salva tudo que está pendente. O que falhar continua guardado para a próxima tentativa. */
const saveAll = async () => {
    showColor.value = false;
    draft.value = null;
    selected.value = null;
    redraw();
    for (const area of [...pending.values()]) await persist(area);
    redraw();
};

let menuPoint = L.latLng(0, 0);
/** Sem área: menu do clique no vazio. */
const openMenu = (event: MouseEvent, area: IMapArea | null, point: L.LatLng) => {
    event.preventDefault();
    menuPoint = point;
    target.value = area;
    menuContainer.value = (document.fullscreenElement as HTMLElement | null) ?? 'body';
    menuRef.value?.show(event);
};

const isDraft = () => !!draft.value && target.value?.id === draft.value.id;
const current = () => (isDraft() ? draft.value! : target.value!);

const remove = (area: IMapArea) => {
    const discard = () => {
        forget(area.id);
        areas.value = areas.value.filter((item) => item.id !== area.id);
        redraw();
    };
    if (isNewArea(area)) return discard();
    confirm.require({
        header: 'Excluir área',
        message: `Excluir a área "${area.name}"?`,
        acceptProps: { label: 'Sim', severity: 'danger' },
        rejectProps: { label: 'Não', severity: 'secondary', outlined: true },
        accept: async () => {
            try {
                await MapAreaService.remove(area.id);
                discard();
                toast.add({ severity: 'success', summary: 'Mapa tático', detail: 'Área excluída.', life: 3000 });
            } catch (error) {
                fail('Não foi possível excluir a área.', error);
            }
        },
    });
};

/** Deixa a área do menu em edição (sem perder o ponto ou rótulo selecionado se ela já estiver). */
const focus = () => {
    if (!isDraft()) edit(current());
    return draft.value!;
};

const askText = (mode: 'area' | 'label' | 'newLabel') => {
    const area = focus();
    textMode.value = mode;
    textInitial.value = mode === 'area' ? area.name : mode === 'label' ? area.labels[selected.value!.index]!.text : '';
    showRename.value = true;
};

const askFreeLabel = () => {
    textMode.value = 'freeLabel';
    textInitial.value = '';
    showRename.value = true;
};

let created = 0;
const nextZ = () => Math.max(0, ...shown().map((area) => area.z)) + 1;

const applyText = ({ valid, values }: FormSubmitEvent) => {
    if (!valid) return;
    showRename.value = false;
    const text = String(values.name).trim();
    if (textMode.value === 'freeLabel') {
        draft.value = { id: `${NEW_AREA}${++created}`, name: text, color: '#ffffffff', points: [], labels: [{ text, at: round(menuPoint) }], z: nextZ() };
        selected.value = { type: 'label', index: 0 };
        touch(draft.value);
        return redraw();
    }
    const area = draft.value;
    if (!area) return;
    if (textMode.value === 'area') {
        // os rótulos que repetiam o nome acompanham o nome novo
        for (const label of area.labels) if (label.text === area.name) label.text = text;
        area.name = text;
    } else if (textMode.value === 'label') {
        area.labels[selected.value!.index]!.text = text;
    } else {
        const position = round(menuPoint);
        area.labels.push({ text, at: isInside(position, area.points) ? position : null });
    }
    touch(area);
    redraw();
};

const askColor = () => {
    focus();
    showColor.value = true;
};

const setColor = (color: string) => {
    if (!draft.value) return;
    draft.value.color = color;
    touch(draft.value);
    drawPreview();
    drawHandles();
};

const drawingNew = () => !!draft.value && isNewArea(draft.value) && !isFreeLabel(draft.value);

const menuItems = computed(() => {
    const area = target.value && current();
    const newArea = { label: 'Nova área aqui', icon: 'ri-add-line', visible: !drawingNew(), command: () => { select(null); addPoint(menuPoint); } };
    if (!area) return [{ label: 'Adicionar rótulo aqui', icon: 'ri-add-box-line', command: askFreeLabel }];
    const free = isFreeLabel(area);
    const picked = (type: 'point' | 'label') => !free && isDraft() && selected.value?.type === type;
    // dentro da área o rótulo é dela; fora, fica solto no mapa
    const addLabel = () => (isInside(round(menuPoint), area.points) ? askText('newLabel') : askFreeLabel());
    return [
        { ...newArea, visible: !free && newArea.visible },
        { label: 'Editar pontos', icon: 'ri-edit-2-line', visible: !free, disabled: isDraft(), command: () => edit(current()) },
        { label: 'Excluir ponto', icon: 'ri-map-pin-line', visible: picked('point'), command: removeSelected },
        { label: 'Renomear rótulo', icon: 'ri-price-tag-3-line', visible: picked('label'), command: () => askText('label') },
        { label: 'Excluir rótulo', icon: 'ri-close-circle-line', visible: picked('label'), command: removeSelected },
        { label: 'Adicionar rótulo aqui', icon: 'ri-add-box-line', visible: !free, command: addLabel },
        { label: 'Mudar cor', icon: 'ri-palette-line', command: askColor },
        { label: 'Salvar', icon: 'ri-save-line', disabled: !pending.has(area.id) && !isDraft(), command: () => save(current()) },
        { label: 'Renomear', icon: 'ri-text', command: () => askText('area') },
        { label: 'Excluir', icon: 'ri-delete-bin-line', command: () => remove(current()) },
    ];
});

/** Clique no vazio: solta a área selecionada; sem seleção (ou numa área nova) acrescenta um ponto. */
const onMapClick = (event: L.LeafletMouseEvent) => {
    if (!props.editing) return;
    if (draft.value && !drawingNew()) return select(null);
    addPoint(event.latlng);
};

function addPoint(position: L.LatLng) {
    const all = shown();
    // a área nova fica sempre um nível acima de tudo que já existe
    draft.value ??= {
        id: `${NEW_AREA}${++created}`, name: `ÁREA ${all.length + 1}`, color: AREA_COLORS[all.length % AREA_COLORS.length]!,
        points: [], labels: [{ text: `ÁREA ${all.length + 1}`, at: null }], z: nextZ(),
    };
    draft.value.points.push(snapped(position, null, [draft.value.points[draft.value.points.length - 1]]));
    selected.value = null;
    touch(draft.value);
    redraw();
}

const onMapMenu = (event: L.LeafletMouseEvent) => {
    if (!props.editing) return;
    openMenu(event.originalEvent, draft.value, event.latlng);
};

const onKey = (event: KeyboardEvent) => {
    if (!props.editing || (event.target as HTMLElement).closest?.('input, textarea, [role="dialog"]')) return;
    // Esc solta a área (as alterações continuam pendentes)
    if (event.key === 'Escape' && draft.value && !showRename.value) {
        showColor.value = false;
        menuRef.value?.hide();
        select(null);
    } else if (event.key === 'Delete' && selected.value) {
        event.preventDefault();
        removeSelected();
    }
};

watch(() => props.editing, (editing) => {
    if (editing) {
        props.map.boxZoom.disable();
        redraw();
    } else {
        props.map.boxZoom.enable();
        saveAll();
    }
});
watch(areas, redraw);

onMounted(() => {
    handles.addTo(props.map);
    props.map.on('click', onMapClick);
    props.map.on('contextmenu', onMapMenu);
    window.addEventListener('keydown', onKey);
    for (const type of shiftEvents) window.addEventListener(type, trackShift, true);
    redraw();
});

onBeforeUnmount(() => {
    props.map.off('click', onMapClick);
    props.map.off('contextmenu', onMapMenu);
    window.removeEventListener('keydown', onKey);
    for (const type of shiftEvents) window.removeEventListener(type, trackShift, true);
    handles.remove();
});
</script>

<style>
/* global: os marcadores são criados pelo Leaflet, fora do template */
.area-handle {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid var(--p-surface-0);
    box-shadow: 0 0 4px var(--p-surface-950);
    cursor: grab;
}

.area-movable.leaflet-interactive {
    cursor: move;
}

.area-handle-vertex {
    background: var(--p-red-500);
}

.area-handle-selected {
    background: var(--p-yellow-400);
    outline: 2px solid var(--p-surface-950);
    transform: scale(1.3);
}

/* três classes: precisa vencer o transform do .tactical-rotated-box, senão o rótulo fica pendurado pelo canto */
.area-label-anchor .tactical-rotated-box.area-label {
    position: absolute;
    transform: translate(-50%, -50%);
    white-space: nowrap;
    cursor: move;
}

.area-label-anchor .tactical-rotated-box.area-label.area-handle-selected {
    width: auto;
    height: auto;
    border-radius: 0.25rem;
    background: var(--p-surface-950);
    outline: 2px solid var(--p-yellow-400);
}

.area-handle-middle {
    background: var(--p-sky-500);
    transform: scale(0.7);
}
</style>
